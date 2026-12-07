/// <reference types="node" />

import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ResultState } from '@/core/result-state';
import { createLocalApp } from '@/di/local-app';
import {
  sampleAudioModel,
  sampleAudioPrompt,
  sampleAudioMaxBytes,
} from '@/domain/entities/audio/sample-audio';
import type { SampleAudioFiles } from '@/domain/services/audio-ports';
import {
  maxSpeechChunkLength,
  planArticleSpeech,
} from '@/domain/use-cases/audio/chunk-text';
import { wavDuration } from '@/domain/use-cases/audio/wav';
import { createGeminiProvider } from '@/infrastructure/ai/gemini-provider';

import { openTestDatabase } from '../test-utils/open-test-database';
import { wavFixture } from '../test-utils/wav-fixture';

const metadata = {
  provider: 'gemini',
  model: sampleAudioModel,
  promptVersion: sampleAudioPrompt,
  schemaVersion: 1,
};
const audio = wavFixture();
const digest = async (text: string | Uint8Array) =>
  createHash('sha256').update(text).digest('hex');

function value<T, E>(result: ResultState<T, E>) {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

function wire(mimeType = 'audio/wav', bytes = audio) {
  return JSON.stringify({
    status: 200,
    body: JSON.stringify({
      candidates: [
        {
          finishReason: 'STOP',
          content: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: Buffer.from(bytes).toString('base64'),
                },
              },
            ],
          },
        },
      ],
    }),
  });
}

function fileStore() {
  const stored = new Map<string, Uint8Array>();
  const files: SampleAudioFiles = {
    async put(bytes) {
      const fileId = randomUUID();
      stored.set(fileId, bytes);
      return {
        kind: 'right',
        value: { fileId, checksum: await digest(bytes) },
      };
    },
    async matches(asset) {
      const bytes = stored.get(asset.fileId);
      return {
        kind: 'right',
        value:
          !!bytes &&
          bytes.length === asset.byteLength &&
          (await digest(bytes)) === asset.checksum,
      };
    },
    async remove(id) {
      stored.delete(id);
      return { kind: 'right', value: undefined };
    },
  };
  return { stored, files };
}

async function start(
  database: ReturnType<typeof openTestDatabase>['database'],
  files: SampleAudioFiles,
) {
  const app = createLocalApp(
    async () => database,
    () => new Date('2026-12-02T09:00:00Z'),
  );
  const { profile, languageProfile } = value(await app.initialize());
  const scope = { ownerId: profile.id, languageProfileId: languageProfile.id };
  const response = jest
    .fn<Promise<string>, [string, string, string, string, string]>()
    .mockResolvedValue(wire());
  const ai = app.ai(scope.ownerId, {
    provider: createGeminiProvider(
      { request: response, cancel: jest.fn() },
      'fixture',
    ),
    config: { id: 'fixture', models: { synthesize: metadata } },
    getAccess: () => ({ aiEnabled: true, providerConfigId: 'fixture' }),
    digest,
    limits: {
      maxStringLength: 4000,
      maxItems: 25,
      maxRequestBytes: 32768,
      maxResponseBytes: 65536,
      maxAudioBytes: sampleAudioMaxBytes,
      timeoutMs: 1000,
    },
  });
  const compose = (enabled: boolean, voice = 'Kore') =>
    app.sampleAudio(scope, {
      voice,
      locale: 'en-US',
      digest,
      files,
      loadAi: async () => (enabled ? ai : null),
    });
  return { app, scope, response, compose };
}

jest.mock('@/app/feature-flags', () => ({ isGeminiAvailable: () => true }));

test('audio Gemini đúng câu, còn dùng khi dựng lại service offline và tái tạo file thiếu', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gstudy-reference-audio-'));
  const path = join(directory, 'app.sqlite');
  let connection = openTestDatabase(path);
  try {
    const store = fileStore();
    const first = await start(connection.database, store.files);
    const library = first.app.library(first.scope);
    const draft = {
      title: 'Listen',
      sourceText: 'Good morning. See you.',
      tags: [],
    };
    const lesson = value(await library.save(draft, null));
    const document = value(await first.app.reader(first.scope).read(lesson.id));
    const source = {
      materialId: lesson.id,
      contentVersion: document.contentVersion,
      segmentId: document.segments[0].id,
      text: document.segments[0].text,
    };
    const enabled = first.compose(true);
    const signal = new AbortController().signal;
    expect(value(await enabled.read(source))).toBeNull();
    expect(await enabled.generate(source, signal, false)).toMatchObject({
      error: { reason: 'consentRequired' },
    });
    expect(first.response).not.toHaveBeenCalled();
    const saved = value(await enabled.generate(source, signal, true));
    expect(saved.durationMs).toBe(1000);
    const [, model, body] = first.response.mock.calls[0];
    expect(model).toBe(sampleAudioModel);
    expect(JSON.parse(body)).toEqual({
      contents: [{ role: 'user', parts: [{ text: 'Good morning.' }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
        },
      },
    });

    connection.close();
    connection = openTestDatabase(path);
    const restarted = await start(connection.database, store.files);
    const { database } = connection;
    const offline = restarted.compose(false);
    expect(value(await offline.read(source))).toEqual(saved);
    expect(value(await offline.generate(source, signal, false))).toEqual(saved);
    expect(restarted.response).not.toHaveBeenCalled();
    expect(
      value(await restarted.compose(false, 'Puck').read(source)),
    ).toBeNull();

    store.stored.delete(saved.fileId);
    expect(value(await offline.read(source))).toBeNull();
    expect(
      (await database.execute('SELECT status FROM audio_assets')).rows,
    ).toEqual([{ status: 'missing' }]);
    const [one, two] = await Promise.all([
      restarted.compose(true).generate(source, signal, true),
      restarted.compose(true).generate(source, signal, true),
    ]);
    const replacement = value(one);
    expect(value(two)).toEqual(replacement);
    expect([...store.stored.keys()]).toEqual([replacement.fileId]);
    expect(replacement.fileId).not.toBe(saved.fileId);
    expect(
      (await database.execute('SELECT status, revision FROM audio_assets'))
        .rows,
    ).toEqual([{ status: 'ready', revision: 3 }]);

    value(
      await restarted.app
        .library(restarted.scope)
        .save({ ...draft, sourceText: 'It changed.' }, lesson, true),
    );
    expect(await offline.read(source)).toMatchObject({
      error: { code: 'stale' },
    });
    expect(value(await offline.read(source, true))).toEqual(replacement);
    expect(store.stored.get(replacement.fileId)).toEqual(audio);
    expect((await database.execute('PRAGMA foreign_key_check')).rows).toEqual(
      [],
    );
  } finally {
    connection.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('Gemini nghe cả bài gộp nhiều câu, cache riêng với audio từng câu', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { files } = fileStore();
    const runtime = await start(database, files);
    const lesson = value(
      await runtime.app.library(runtime.scope).save(
        {
          title: 'Article',
          sourceText: 'Good morning. Come in. Have a seat.',
          tags: [],
        },
        null,
      ),
    );
    const document = value(
      await runtime.app.reader(runtime.scope).read(lesson.id),
    );
    const chunks = planArticleSpeech(document);
    expect(chunks).toHaveLength(1);
    const { source, sentences } = chunks[0];
    const service = runtime.compose(true);
    const signal = new AbortController().signal;
    const saved = value(await service.generate(source, signal, true));
    expect(runtime.response).toHaveBeenCalledTimes(1);
    expect(JSON.parse(runtime.response.mock.calls[0][2])).toMatchObject({
      contents: [
        { parts: [{ text: 'Good morning.\nCome in.\nHave a seat.' }] },
      ],
    });
    expect(value(await runtime.compose(false).read(source))).toEqual(saved);
    expect(value(await service.read(sentences[0]))).toBeNull();
    expect(
      await service.generate(
        { ...source, text: 'Wrong article.' },
        signal,
        true,
      ),
    ).toMatchObject({ kind: 'left', error: { code: 'stale' } });
    expect(runtime.response).toHaveBeenCalledTimes(1);
    value(await service.generate(sentences[0], signal, true));
    expect(runtime.response).toHaveBeenCalledTimes(2);
  } finally {
    close();
  }
});

test('chia câu dài thành các phần trong giới hạn mà giữ đúng câu nguồn', () => {
  const text = 'AB '.repeat(800).trimEnd() + '.';
  const chunks = planArticleSpeech({
    id: 'article',
    contentVersion: 1,
    segments: [
      { id: 'long', text },
      { id: 'short', text: 'Next.' },
    ],
  });
  const long = chunks.filter(({ source }) => source.segmentId === 'long');
  expect(long.length).toBeGreaterThan(1);
  expect(
    long.every(({ source }) => source.text.length <= maxSpeechChunkLength),
  ).toBe(true);
  expect(long.map(({ source }) => source.text).join('')).toBe(text);
  expect(long.map(({ source }) => source.article?.partIndex)).toEqual(
    long.map((_, index) => index),
  );
  expect(chunks.at(-1)?.source).toMatchObject({
    segmentId: 'short',
    text: 'Next.',
  });
});

test('từ chối WAV hỏng, dọn tệp khi hủy hoặc SQLite lưu thất bại', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { files, stored } = fileStore();
    const controller = new AbortController();
    const runtime = await start(database, {
      ...files,
      async put(bytes) {
        const result = await files.put(bytes);
        controller.abort();
        return result;
      },
    });
    const lesson = value(
      await runtime.app
        .library(runtime.scope)
        .save({ title: 'Test', sourceText: 'Try again.', tags: [] }, null),
    );
    const document = value(
      await runtime.app.reader(runtime.scope).read(lesson.id),
    );
    const source = {
      materialId: lesson.id,
      contentVersion: 1,
      segmentId: document.segments[0].id,
      text: document.segments[0].text,
    };
    runtime.response.mockResolvedValueOnce(
      wire('audio/wav', audio.slice(0, 44)),
    );
    expect(
      await runtime.compose(true).generate(source, controller.signal, true),
    ).toMatchObject({ error: { code: 'invalidAudio' } });
    expect(stored.size).toBe(0);
    expect(
      await runtime.compose(true).generate(source, controller.signal, true),
    ).toMatchObject({ error: { code: 'cancelled' } });
    expect(stored.size).toBe(0);
    await database.execute(`CREATE TRIGGER fail_audio BEFORE INSERT ON audio_assets
      BEGIN SELECT RAISE(ABORT, 'fixture'); END`);
    const retry = await start(database, files);
    expect(
      await retry
        .compose(true)
        .generate(source, new AbortController().signal, true),
    ).toMatchObject({ error: { code: 'storage' } });
    expect(stored.size).toBe(0);
    expect(
      (await database.execute('SELECT id FROM audio_assets')).rows,
    ).toEqual([]);
  } finally {
    close();
  }
});

test('WAV validator trả thời lượng khi khớp header và từ chối sai codec hoặc chunk cắt ngắn', () => {
  expect(wavDuration(audio)).toBe(1000);
  expect(wavDuration(audio.slice(0, 47))).toBeNull();
  const wrongRate = audio.slice();
  new DataView(wrongRate.buffer).setUint32(24, 16_000, true);
  expect(wavDuration(wrongRate)).toBeNull();
});
