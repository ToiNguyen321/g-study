/// <reference types="node" />
import type { ResultState } from '@/core/result-state';
import { createLocalApp } from '@/di/local-app';
import type { AssessmentPayload } from '@/domain/entities/ai/ai';
import { aiFailure } from '@/domain/entities/ai/ai';
import type { ReadSpeakingAudio } from '@/domain/entities/speaking/speaking';
import { speakingFailure } from '@/domain/entities/speaking/speaking';
import type { AiProvider } from '@/domain/services/ai/ports';
import type { RecordingDevice } from '@/domain/services/recording-ports';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openTestDatabase } from '../test-utils/open-test-database';

function value<T, E>(result: ResultState<T, E>) {
  if (result.kind === 'left') throw result.error;
  return result.value;
}
const metadata = {
  provider: 'fixture',
  model: 'fixture-speaking',
  promptVersion: 'speaking-1',
  schemaVersion: 1,
};
const output: AssessmentPayload = {
  summary: 'Nói rõ ràng.',
  score: null,
  metrics: {},
  errors: [],
  suggestions: ['Luyện nhịp câu.'],
  transcript: 'Hello there.',
};
function asset(index: number) {
  return {
    fileId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    checksum: 'a'.repeat(64),
    byteLength: 4,
    durationMs: 1400,
  };
}
const signal = () => new AbortController().signal;

async function setup(
  database: ReturnType<typeof openTestDatabase>['database'],
) {
  const app = createLocalApp(
    async () => database,
    () => new Date('2026-12-02T10:00:00Z'),
  );
  const workspace = value(await app.initialize());
  const scope = {
    ownerId: workspace.profile.id,
    languageProfileId: workspace.languageProfile.id,
  };
  const library = app.library(scope);
  const material = value(
    await library.save(
      {
        title: 'Speaking',
        tags: [],
        sourceText: 'Hello there. Next sentence.',
      },
      null,
    ),
  );
  const reader = app.reader(scope);
  const segment = value(await reader.read(material.id)).segments[0];
  const location = {
    materialId: material.id,
    contentVersion: 1,
    segmentId: segment.id,
  };
  const readAudio = jest.fn<
    ReturnType<ReadSpeakingAudio>,
    Parameters<ReadSpeakingAudio>
  >(async () => ({
    kind: 'right' as const,
    value: { bytes: new Uint8Array([1, 2, 3, 4]), mimeType: 'audio/mp4' },
  }));
  const native = {
    request: jest.fn<
      Promise<string>,
      [string, string, string, string, string]
    >(),
    cancel: jest.fn(),
  };
  native.request.mockImplementation(async () =>
    JSON.stringify({
      status: 200,
      body: JSON.stringify({
        candidates: [
          {
            finishReason: 'STOP',
            content: { parts: [{ text: JSON.stringify(output) }] },
          },
        ],
      }),
    }),
  );
  const service = app.ai(scope.ownerId, {
    config: { id: 'test-config', models: { assessSpeaking: metadata } },
    limits: {
      maxStringLength: 4000,
      maxItems: 25,
      maxAudioBytes: 1024,
      maxRequestBytes: 4096,
      maxResponseBytes: 65536,
      timeoutMs: 2000,
    },
    getAccess: () => ({ aiEnabled: true, providerConfigId: 'test-config' }),
    digest: async () => 'b'.repeat(64),
    provider: {
      async generate(request, requestSignal) {
        try {
          const response = JSON.parse(
            await native.request('', '', JSON.stringify(request.input), '', ''),
          );
          const body = JSON.parse(response.body);
          return {
            kind: 'right',
            value: {
              metadata: request.metadata,
              output: JSON.parse(body.candidates[0].content.parts[0].text),
            },
          };
        } catch {
          return aiFailure(requestSignal.aborted ? 'cancelled' : 'offline');
        }
      },
    } satisfies AiProvider,
  });
  const speaking = app.speaking(scope, 'en-US', readAudio, async () => service);
  let take = 1;
  const device: RecordingDevice = {
    requestPermission: async () => ({ kind: 'right', value: undefined }),
    start: async () => ({ kind: 'right', value: undefined }),
    state: async () => ({
      kind: 'right',
      value: { durationMs: 1400, finished: false },
    }),
    finish: async () => ({ kind: 'right', value: asset(take++) }),
    cancel: async () => {},
    matches: async () => ({ kind: 'right', value: true }),
    remove: jest.fn(async () => ({ kind: 'right' as const, value: undefined })),
  };
  const recording = app.recording(scope, device);
  return {
    app,
    scope,
    material,
    library,
    reader,
    location,
    speaking,
    recording,
    readAudio,
    native,
    device,
  };
}

test('nộp bài nguyên tử, nộp lặp cùng ID; ghi lại giữ bản cũ và lịch sử sau mở DB, sửa nguồn', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gstudy-speaking-'));
  const path = join(dir, 'app.sqlite');
  let connection = openTestDatabase(path);
  try {
    const runtime = await setup(connection.database);
    const { location, recording, speaking, material, library } = runtime;
    value(
      await recording.finish(
        location,
        'record-1',
        null,
        signal(),
        'listenRepeat',
      ),
    );
    expect(value(await recording.read(location))?.mode).toBe('listenRepeat');
    const [first, retry] = await Promise.all([
      speaking.submit(location, asset(1).fileId, 'listenRepeat'),
      speaking.submit(location, asset(1).fileId, 'listenRepeat'),
    ]);
    expect(value(first).id).toBe(value(retry).id);
    expect(value(await recording.read(location))).toBeNull();
    value(await recording.finish(location, 'record-2', null, signal()));
    const second = value(
      await speaking.submit(location, asset(2).fileId, 'readAloud'),
    );
    expect(second.id).not.toBe(value(first).id);
    expect(runtime.device.remove).not.toHaveBeenCalled();
    const before = value(await speaking.readResult(value(first).id));
    value(
      await library.save(
        { title: material.title, tags: [], sourceText: 'Changed reference.' },
        material,
        true,
      ),
    );
    expect(value(await speaking.readResult(value(first).id))).toEqual(before);
    connection.close();
    connection = openTestDatabase(path);
    const reopened = createLocalApp(
      async () => connection.database,
      () => new Date(),
    );
    value(await reopened.initialize());
    expect(
      value(
        await reopened
          .speaking(runtime.scope, 'en-US', runtime.readAudio, async () => null)
          .readResult(value(first).id),
      ),
    ).toEqual(before);
    expect(
      (await connection.database.execute('SELECT id FROM audio_assets')).rows,
    ).toHaveLength(2);
    expect(
      (await connection.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
    expect(
      value(
        await reopened.dictation(runtime.scope, 'en').practiceKind(second.id),
      ),
    ).toBe('speaking');
  } finally {
    connection.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('lỗi khi nộp rollback cả phiên và bài, giữ nháp; chặn shadowing và sai scope/version', async () => {
  const connection = openTestDatabase();
  try {
    const { recording, speaking, location, app, scope, readAudio } =
      await setup(connection.database);
    value(await recording.finish(location, 'record', null, signal()));
    await connection.database.execute(
      `CREATE TRIGGER fail_submit BEFORE INSERT ON practice_attempts BEGIN SELECT RAISE(ABORT, 'fixture'); END`,
    );
    expect(
      await speaking.submit(location, asset(1).fileId, 'readAloud'),
    ).toMatchObject({ error: { code: 'storage' } });
    expect(
      (await connection.database.execute('SELECT id FROM practice_sessions'))
        .rows,
    ).toHaveLength(0);
    expect(value(await recording.read(location))?.asset.fileId).toBe(
      asset(1).fileId,
    );
    await connection.database.execute('DROP TRIGGER fail_submit');
    expect(
      await speaking.submit(location, asset(1).fileId, 'shadowing'),
    ).toMatchObject({ error: { code: 'unsupported' } });
    expect(
      await speaking.submit(
        { ...location, contentVersion: 2 },
        asset(1).fileId,
        'readAloud',
      ),
    ).toMatchObject({ error: { code: 'stale' } });
    const saved = value(
      await speaking.submit(location, asset(1).fileId, 'readAloud'),
    );
    expect(
      await app
        .speaking(
          { ...scope, languageProfileId: 'wrong-profile' },
          'en',
          readAudio,
          async () => null,
        )
        .readResult(saved.id),
    ).toMatchObject({ error: { code: 'notFound' } });
  } finally {
    connection.close();
  }
});

test('chỉ đọc/gửi audio sau consent, AI lỗi/response sai giữ bài; retry append vào cùng attempt', async () => {
  const connection = openTestDatabase();
  try {
    const { recording, speaking, location, native, readAudio } = await setup(
      connection.database,
    );
    value(await recording.finish(location, 'record', null, signal()));
    const saved = value(
      await speaking.submit(location, asset(1).fileId, 'readAloud'),
    );
    const options = {
      signal: signal(),
      discloseExternalProcessing: true,
      sendRecording: true,
    };
    expect(
      await speaking.grade(saved.id, { ...options, sendRecording: false }),
    ).toMatchObject({ error: { reason: 'consentRequired' } });
    expect(readAudio).not.toHaveBeenCalled();
    expect(native.request).not.toHaveBeenCalled();
    native.request.mockRejectedValueOnce({ code: 'offline' });
    expect(await speaking.grade(saved.id, options)).toMatchObject({
      error: { reason: 'offline' },
    });
    native.request.mockResolvedValueOnce(
      JSON.stringify({
        status: 200,
        body: JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [{ text: JSON.stringify({ ...output, score: 101 }) }],
              },
            },
          ],
        }),
      }),
    );
    expect(await speaking.grade(saved.id, options)).toMatchObject({
      error: { reason: 'invalidResponse' },
    });
    expect(value(await speaking.readResult(saved.id)).assessments).toHaveLength(
      0,
    );
    value(await speaking.grade(saved.id, options));
    value(await speaking.grade(saved.id, options));
    const snapshot = value(await speaking.readResult(saved.id));
    expect(snapshot.attempt).toEqual(saved);
    expect(snapshot.assessments).toHaveLength(2);
    expect(snapshot.assessments[0].output.score).toBeNull();
    const body = JSON.parse(native.request.mock.calls[2][2]);
    expect(body.audio.mimeType).toBe('audio/mp4');
    expect(Object.values(body.audio.bytes)).toEqual([1, 2, 3, 4]);
    expect(JSON.stringify(body)).not.toContain(saved.id);
    expect(
      (await connection.database.execute('SELECT id FROM practice_attempts'))
        .rows,
    ).toHaveLength(1);
  } finally {
    connection.close();
  }
});

test('hủy sau provider không ghi assessment và lỗi file giữ snapshot', async () => {
  const connection = openTestDatabase();
  try {
    const { recording, speaking, location, native, readAudio } = await setup(
      connection.database,
    );
    value(await recording.finish(location, 'record', null, signal()));
    const saved = value(
      await speaking.submit(location, asset(1).fileId, 'readAloud'),
    );
    const controller = new AbortController();
    native.request.mockImplementationOnce(async () => {
      controller.abort();
      throw { code: 'cancelled' };
    });
    expect(
      await speaking.grade(saved.id, {
        signal: controller.signal,
        discloseExternalProcessing: true,
        sendRecording: true,
      }),
    ).toMatchObject({ error: { reason: 'cancelled' } });
    expect(value(await speaking.readResult(saved.id)).assessments).toHaveLength(
      0,
    );
    expect(value(await speaking.readResult(saved.id)).attempt).toEqual(saved);
    readAudio.mockResolvedValueOnce(speakingFailure({ code: 'missing' }));
    expect(
      await speaking.grade(saved.id, {
        signal: signal(),
        discloseExternalProcessing: true,
        sendRecording: true,
      }),
    ).toMatchObject({ error: { code: 'missing' } });
    expect(value(await speaking.readResult(saved.id)).attempt).toEqual(saved);
  } finally {
    connection.close();
  }
});

test('bấm nhận xét hai lần không tạo hai request/assessment', async () => {
  const connection = openTestDatabase();
  try {
    const { recording, speaking, location, native } = await setup(
      connection.database,
    );
    value(await recording.finish(location, 'record', null, signal()));
    const saved = value(
      await speaking.submit(location, asset(1).fileId, 'readAloud'),
    );
    let release = () => {};
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });
    const original = native.request.getMockImplementation();
    if (!original) throw new Error('Missing test provider');
    native.request.mockImplementationOnce(async (...args) => {
      await gate;
      return original(...args);
    });
    const options = {
      signal: signal(),
      discloseExternalProcessing: true,
      sendRecording: true,
    };
    const pending = speaking.grade(saved.id, options);
    expect(await speaking.grade(saved.id, options)).toMatchObject({
      error: { code: 'conflict' },
    });
    release();
    value(await pending);
    expect(native.request).toHaveBeenCalledTimes(1);
    expect(value(await speaking.readResult(saved.id)).assessments).toHaveLength(
      1,
    );
  } finally {
    connection.close();
  }
});
