/// <reference types="node" />
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ResultState } from '@/core/result-state';
import { createLocalApp } from '@/di/local-app';
import type { AiProvider } from '@/domain/services/ai/ports';
import { openTestDatabase } from '../test-utils/open-test-database';

function value<T, E>(result: ResultState<T, E>) {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

const provider: AiProvider = {
  async generate(request) {
    if (request.task === 'assessTranslation') {
      return {
        kind: 'right',
        value: {
          task: 'assessTranslation',
          source: 'provider',
          metadata: {
            provider: 'fake',
            model: 'fake-model',
            promptVersion: '1',
            schemaVersion: 1,
          },
          output: {
            summary: 'Cần chỉnh giới từ.',
            score: 80,
            metrics: {},
            errors: [
              {
                type: 'grammar',
                original: 'since two years',
                correction: 'for two years',
                explanation: 'Dùng for với khoảng thời gian.',
                severity: 'medium',
              },
            ],
            suggestions: [],
          },
        },
      };
    }
    throw new Error(`Unexpected task ${request.task}`);
  },
};

test('F07-A4/A5: lưu lỗi idempotent từ đánh giá dịch & chính tả, resolve/reopen và giữ snapshot khi sửa/archive nguồn', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gstudy-mistakes-'));
  const path = join(dir, 'app.sqlite');
  let connection = openTestDatabase(path);
  const now = () => new Date('2026-12-02T10:00:00.000Z');
  try {
    const app = createLocalApp(async () => connection.database, now);
    const workspace = value(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const library = app.library(scope);
    const reader = app.reader(scope);
    const material = value(
      await library.save(
        {
          title: 'Grammar notes',
          tags: [],
          sourceText: 'I have lived here for two years.',
        },
        null,
      ),
    );
    const segment = value(await reader.read(material.id)).segments[0];
    const location = {
      materialId: material.id,
      contentVersion: 1,
      segmentId: segment.id,
    };

    const aiService = app.ai(scope.ownerId, {
      config: {
        id: 'fake-config',
        models: {
          assessTranslation: {
            provider: 'fake',
            model: 'fake-model',
            promptVersion: '1',
            schemaVersion: 1,
          },
        },
      },
      limits: {
        maxStringLength: 4000,
        maxItems: 25,
        maxAudioBytes: 1024,
        maxRequestBytes: 4096,
        maxResponseBytes: 65536,
        timeoutMs: 2000,
      },
      getAccess: () => ({ aiEnabled: true, providerConfigId: 'fake-config' }),
      digest: async text => text,
      provider,
    });
    const translation = app.translation(
      scope,
      { sourceLanguage: 'en', targetLanguage: 'vi' },
      async () => aiService,
    );
    const draft = value(await translation.open(location, 'forward'));
    const submitted = value(
      await translation.writeAttempt(
        draft,
        'Tôi sống ở đây since two years.',
        true,
      ),
    );
    value(
      await translation.grade(submitted.id, {
        signal: new AbortController().signal,
        discloseExternalProcessing: true,
      }),
    );
    const assessmentId = value(await translation.readResult(submitted.id))
      .assessments[0].id;

    const dictation = app.dictation(scope, 'en');
    const dictationDraft = value(await dictation.open(location));
    const dictationSubmitted = value(
      await dictation.submit(
        dictationDraft,
        'I have lived here two years.',
        false,
      ),
    );
    const dictationAssessmentId = value(
      await dictation.readResult(dictationSubmitted.id),
    ).assessment.id;

    const mistakes = app.mistakes(scope);
    // Saving the same assessment error concurrently/twice produces exactly one record.
    const [firstSave, secondSave] = await Promise.all([
      mistakes.saveFromAssessment(assessmentId, 0),
      mistakes.saveFromAssessment(assessmentId, 0),
    ]);
    expect(value(firstSave).id).toBe(value(secondSave).id);
    expect(value(firstSave)).toMatchObject({
      type: 'grammar',
      original: 'since two years',
      correction: 'for two years',
      practiceType: 'translation',
      status: 'open',
      canRetry: true,
      sourceCurrent: true,
      sourceDirection: 'forward',
    });

    const dictationMistake = value(
      await mistakes.saveFromAssessment(dictationAssessmentId, 0),
    );
    expect(dictationMistake).toMatchObject({
      type: 'listening',
      correction: 'for',
      practiceType: 'dictation',
      status: 'open',
      canRetry: true,
    });

    expect(value(await mistakes.savedForAttempt(submitted.id))).toHaveLength(1);
    expect(
      value(await mistakes.list({ status: 'open', type: 'grammar' })),
    ).toHaveLength(1);
    expect(
      value(await mistakes.list({ status: 'open', practiceType: 'dictation' })),
    ).toHaveLength(1);

    // Resolve and check stale revision conflict.
    const resolved = value(
      await mistakes.setStatus({
        id: value(firstSave).id,
        revision: value(firstSave).revision,
        status: 'resolved',
      }),
    );
    expect(resolved.status).toBe('resolved');
    expect(
      await mistakes.setStatus({
        id: value(firstSave).id,
        revision: value(firstSave).revision,
        status: 'open',
      }),
    ).toMatchObject({ kind: 'left', error: { code: 'conflict' } });

    // Edit source material to v2; mistake snapshot stays readable and canRetry becomes false.
    value(
      await library.save(
        {
          title: material.title,
          tags: [],
          sourceText: 'Updated sentence without old text.',
        },
        material,
        true,
      ),
    );

    connection.close();
    connection = openTestDatabase(path);
    const reopened = createLocalApp(async () => connection.database, now);
    value(await reopened.initialize());
    const reopenedMistakes = reopened.mistakes(scope);
    const loaded = value(await reopenedMistakes.get(resolved.id));
    expect(loaded).toMatchObject({
      status: 'resolved',
      referenceText: 'I have lived here for two years.',
      original: 'since two years',
      correction: 'for two years',
      canRetry: false,
      sourceCurrent: false,
    });
    expect(
      value(await reopenedMistakes.list({ status: 'resolved' })),
    ).toHaveLength(1);
    expect(value(await reopenedMistakes.list({ status: 'open' }))).toHaveLength(
      1,
    );
    expect(
      (await connection.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
  } finally {
    connection.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
