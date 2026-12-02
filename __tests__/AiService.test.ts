/// <reference types="node" />

import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type {
  AiLimits,
  AiMetadata,
  AiRequest,
  AiResult,
} from '@/domain/entities/ai/ai';
import { createLocalApp } from '@/di/local-app';
import type { AiServiceOptions } from '@/domain/use-cases/ai/ai';

import { createFakeAiProvider } from '../test-utils/fake-ai-provider';
import { openTestDatabase } from '../test-utils/open-test-database';

const now = () => new Date('2026-12-02T05:00:00.000Z');
const metadata: AiMetadata = {
  provider: 'fixture',
  model: 'fixture-text',
  promptVersion: 'fixture-1',
  schemaVersion: 1,
};
const limits: AiLimits = {
  maxStringLength: 150,
  maxItems: 3,
  maxRequestBytes: 1_200,
  maxResponseBytes: 1_200,
  maxAudioBytes: 32,
  timeoutMs: 2_000,
};
const options = { consent: { discloseExternalProcessing: true } };
const translation = {
  task: 'translate',
  input: { text: '  Rain 🌧️ ', sourceLanguage: 'en-US', targetLanguage: 'vi' },
} satisfies AiRequest;
const assessment = {
  task: 'assessTranslation',
  attemptId: 'local-attempt-1',
  input: {
    referenceText: 'Rain',
    userAnswer: 'Mưa',
    sourceLanguage: 'en-US',
    targetLanguage: 'vi',
  },
} satisfies AiRequest;
const speaking = {
  task: 'assessSpeaking',
  attemptId: 'local-speaking-1',
  input: {
    referenceText: 'Rain',
    locale: 'en-US',
    mode: 'listenRepeat',
    audio: { bytes: new Uint8Array([1, 2, 3]), mimeType: 'audio/wav' },
  },
} satisfies AiRequest;
const digest = async (input: string) =>
  createHash('sha256').update(input).digest('hex');

function envelope(meta: AiMetadata, output: unknown): AiResult<unknown> {
  return { kind: 'right', value: { metadata: meta, output } };
}

function assessed(score: number | null = null) {
  return {
    summary: 'Fixture assessment',
    score,
    metrics: { accuracy: 95 },
    errors: [],
    suggestions: [],
  };
}

async function start(
  database: ReturnType<typeof openTestDatabase>['database'],
  provider: AiServiceOptions['provider'],
) {
  const app = createLocalApp(async () => database, now);
  const ready = await app.initialize();
  if (ready.kind === 'left') {
    throw ready.error.cause;
  }
  const { settings, profile } = ready.value;
  const access = {
    aiEnabled: settings.aiEnabled,
    providerConfigId: settings.providerConfigId,
    online: true,
  };
  const config: AiServiceOptions['config'] = {
    id: 'fixture-config',
    models: {
      translate: metadata,
      translateBatch: metadata,
      explainVocabulary: metadata,
      assessTranslation: metadata,
      assessSpeaking: metadata,
    },
  };
  const serviceOptions: AiServiceOptions = {
    provider,
    config,
    digest,
    limits,
    getAccess: () => access,
  };
  return {
    app,
    access,
    serviceOptions,
    ownerId: profile.id,
    service: app.ai(profile.id, serviceOptions),
  };
}

function enable(runtime: Awaited<ReturnType<typeof start>>) {
  runtime.access.aiEnabled = true;
  runtime.access.providerConfigId = runtime.serviceOptions.config.id;
}

test('chặn AI mặc định, cấu hình sai, thiếu đồng ý, offline và tác vụ chưa có model', async () => {
  const connection = openTestDatabase();
  try {
    const fake = createFakeAiProvider(async request =>
      envelope(request.metadata, {}),
    );
    const runtime = await start(connection.database, fake.provider);
    expect(await runtime.service.generate(translation, options)).toEqual({
      kind: 'left',
      error: { code: 'disabled' },
    });
    runtime.access.aiEnabled = true;
    expect(await runtime.service.generate(translation, options)).toEqual({
      kind: 'left',
      error: { code: 'notConfigured' },
    });
    enable(runtime);
    expect(await runtime.service.generate(translation)).toEqual({
      kind: 'left',
      error: { code: 'consentRequired' },
    });
    runtime.access.online = false;
    expect(await runtime.service.generate(translation, options)).toEqual({
      kind: 'left',
      error: { code: 'offline' },
    });
    expect(
      await runtime.service.generate(
        {
          task: 'synthesize',
          input: {
            text: 'Rain',
            voice: 'fixture',
            locale: 'en-US',
            settings: {},
          },
        },
        options,
      ),
    ).toEqual({ kind: 'left', error: { code: 'unsupported' } });
    expect(fake.calls).toHaveLength(0);
  } finally {
    connection.close();
  }
});

test('dịch chính xác từng đầu vào, giữ cache SQLite sau khi mở lại và đổi key khi đổi cấu hình', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gstudy-ai-cache-'));
  const path = join(directory, 'app.sqlite');
  let connection = openTestDatabase(path);
  try {
    const fake = createFakeAiProvider(async request =>
      envelope(request.metadata, {
        translatedText: 'Mưa',
        internal: 'ignored',
      }),
    );
    let runtime = await start(connection.database, fake.provider);
    enable(runtime);
    expect(await runtime.service.generate(translation, options)).toEqual({
      kind: 'right',
      value: {
        task: 'translate',
        metadata,
        output: { translatedText: 'Mưa' },
        source: 'provider',
      },
    });
    expect(fake.calls[0].input).toEqual(translation.input);

    connection.close();
    connection = openTestDatabase(path);
    runtime = await start(connection.database, fake.provider);
    enable(runtime);
    runtime.access.online = false;
    expect(await runtime.service.generate(translation)).toMatchObject({
      kind: 'right',
      value: { source: 'cache' },
    });
    expect(fake.calls).toHaveLength(1);

    const variant = {
      ...translation,
      input: { ...translation.input, text: translation.input.text.trim() },
    };
    expect(await runtime.service.generate(variant, options)).toMatchObject({
      kind: 'left',
      error: { code: 'offline' },
    });
    runtime.access.online = true;
    await runtime.service.generate(variant, options);
    runtime.serviceOptions.config.models.translate = {
      ...metadata,
      promptVersion: 'fixture-2',
      schemaVersion: 2,
    };
    await runtime.service.generate(translation, options);
    expect(fake.calls).toHaveLength(3);
    const { rows } = await connection.database.execute(
      'SELECT cache_key, payload, owner_id FROM ai_cache',
    );
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.cache_key).toMatch(/^[a-f0-9]{64}$/);
      expect(row.payload).not.toContain(translation.input.text);
      expect(row.owner_id).toBe(runtime.ownerId);
    }
    runtime.access.online = false;
    expect(
      await runtime.app
        .ai('another-local-owner', runtime.serviceOptions)
        .generate(translation, options),
    ).toMatchObject({ kind: 'left', error: { code: 'offline' } });
  } finally {
    connection.close();
    rmSync(directory, { force: true, recursive: true });
  }
});

test('kiểm tra dữ liệu gợi ý và bỏ qua bản cache sai cấu trúc trước khi tạo lại', async () => {
  const { database, close } = openTestDatabase();
  try {
    const fake = createFakeAiProvider(async request =>
      envelope(request.metadata, { normalizedForm: 'rain', meaning: 'mưa' }),
    );
    const runtime = await start(database, fake.provider);
    enable(runtime);
    const call = {
      task: 'explainVocabulary',
      input: {
        term: 'rain',
        context: 'rain today',
        sourceLanguage: 'en',
        explanationLanguage: 'vi',
        unrelated: 'private fixture',
      },
    } satisfies {
      task: 'explainVocabulary';
      input: AiRequest<'explainVocabulary'>['input'] & { unrelated: string };
    };
    expect(await runtime.service.generate(call, options)).toMatchObject({
      kind: 'right',
      value: { output: { meaning: 'mưa' } },
    });
    expect(fake.calls[0].input).not.toHaveProperty('unrelated');
    await database.execute('UPDATE ai_cache SET payload = \'{"output":{}}\'');
    expect(await runtime.service.generate(call, options)).toMatchObject({
      kind: 'right',
      value: { source: 'provider' },
    });
    expect(fake.calls).toHaveLength(2);
    expect(
      (await database.execute('SELECT cache_key FROM ai_cache')).rows,
    ).toHaveLength(1);
  } finally {
    close();
  }
});

test('không cache đánh giá và không chuyển ID attempt lên provider', async () => {
  const { database, close } = openTestDatabase();
  try {
    const fake = createFakeAiProvider(async request =>
      envelope(request.metadata, assessed()),
    );
    const runtime = await start(database, fake.provider);
    enable(runtime);
    expect(await runtime.service.generate(assessment, options)).toMatchObject({
      kind: 'right',
      value: { output: { score: null } },
    });
    expect(
      await runtime.service.generate(
        { ...assessment, attemptId: 'local-attempt-2' },
        options,
      ),
    ).toMatchObject({ kind: 'right' });
    expect(fake.calls).toHaveLength(2);
    expect(fake.calls[0]).not.toHaveProperty('attemptId');
    expect(fake.calls[0].input).not.toHaveProperty('attemptId');
    expect(
      (await database.execute('SELECT cache_key FROM ai_cache')).rows,
    ).toHaveLength(0);
  } finally {
    close();
  }
});

test.each([
  { score: 101 },
  { metrics: { accuracy: Number.NaN } },
  {
    errors: [
      {
        type: 'unknown',
        severity: 'low',
        original: '',
        correction: '',
        explanation: 'why',
      },
    ],
  },
  {
    errors: [
      {
        type: 'grammar',
        severity: 'critical',
        original: '',
        correction: '',
        explanation: 'why',
      },
    ],
  },
  { suggestions: ['a', 'b', 'c', 'd'] },
  { summary: '' },
  { correctedText: 'x'.repeat(limits.maxStringLength + 1) },
])('từ chối đánh giá ngoài contract %j', async patch => {
  const { database, close } = openTestDatabase();
  try {
    const fake = createFakeAiProvider(async request =>
      envelope(request.metadata, { ...assessed(90), ...patch }),
    );
    const runtime = await start(database, fake.provider);
    enable(runtime);
    expect(await runtime.service.generate(assessment, options)).toEqual({
      kind: 'left',
      error: { code: 'invalidResponse' },
    });
  } finally {
    close();
  }
});

test('kiểm tra kích thước UTF-8 và quyền gửi từng bản ghi trước khi gọi provider', async () => {
  const { database, close } = openTestDatabase();
  try {
    const fake = createFakeAiProvider(async request =>
      envelope(request.metadata, assessed()),
    );
    const runtime = await start(database, fake.provider);
    enable(runtime);
    const bounded = runtime.app.ai(runtime.ownerId, {
      ...runtime.serviceOptions,
      limits: { ...limits, maxRequestBytes: 330 },
    });
    expect(
      await bounded.generate(
        {
          ...translation,
          input: { ...translation.input, text: '🙂'.repeat(75) },
        },
        options,
      ),
    ).toEqual({ kind: 'left', error: { code: 'payloadTooLarge' } });
    expect(await runtime.service.generate(speaking, options)).toEqual({
      kind: 'left',
      error: { code: 'consentRequired' },
    });
    const recordingOptions = {
      consent: { discloseExternalProcessing: true, sendRecording: true },
    };
    expect(
      await runtime.service.generate(
        {
          ...speaking,
          input: {
            ...speaking.input,
            audio: { bytes: new Uint8Array(33), mimeType: 'audio/wav' },
          },
        },
        recordingOptions,
      ),
    ).toEqual({ kind: 'left', error: { code: 'invalidInput' } });
    expect(fake.calls).toHaveLength(0);
    expect(
      await runtime.service.generate(speaking, recordingOptions),
    ).toMatchObject({ kind: 'right' });
    expect(fake.calls).toHaveLength(1);
  } finally {
    close();
  }
});

test('gộp hai yêu cầu giống nhau, hủy một yêu cầu mà không hủy người gọi còn lại', async () => {
  const { database, close } = openTestDatabase();
  try {
    let notify: (signal: AbortSignal) => void = () => {};
    const started = new Promise<AbortSignal>(resolve => {
      notify = resolve;
    });
    let complete: (result: AiResult<unknown>) => void = () => {};
    const fake = createFakeAiProvider(async (_, signal) => {
      notify(signal);
      return new Promise(resolve => {
        complete = resolve;
      });
    });
    const runtime = await start(database, fake.provider);
    enable(runtime);
    const abort = new AbortController();
    const first = runtime.service.generate(translation, {
      ...options,
      signal: abort.signal,
    });
    const second = runtime.service.generate(translation, options);
    const providerSignal = await started;
    // Queue a DB read after both cache lookups before cancelling the first caller.
    await database.execute('SELECT count(*) AS count FROM ai_cache');
    abort.abort();
    expect(await first).toEqual({ kind: 'left', error: { code: 'cancelled' } });
    expect(providerSignal.aborted).toBe(false);
    complete(envelope(metadata, { translatedText: 'mưa' }));
    expect(await second).toMatchObject({ kind: 'right' });
    expect(fake.calls).toHaveLength(1);
  } finally {
    close();
  }
});

test('timeout hủy provider chưa phản hồi, giữ cache trống và chỉ thử lại theo yêu cầu mới', async () => {
  jest.useFakeTimers();
  const { database, close } = openTestDatabase();
  try {
    let notify: (signal: AbortSignal) => void = () => {};
    const started = new Promise<AbortSignal>(resolve => {
      notify = resolve;
    });
    let noResponse = true;
    const fake = createFakeAiProvider(async (request, signal) => {
      if (noResponse) {
        notify(signal);
        return new Promise(() => {});
      }
      return envelope(request.metadata, { translatedText: 'mưa' });
    });
    const runtime = await start(database, fake.provider);
    enable(runtime);
    const pending = runtime.service.generate(translation, options);
    const providerSignal = await started;
    jest.advanceTimersByTime(limits.timeoutMs);
    expect(await pending).toEqual({ kind: 'left', error: { code: 'timeout' } });
    expect(providerSignal.aborted).toBe(true);
    expect(
      (await database.execute('SELECT cache_key FROM ai_cache')).rows,
    ).toHaveLength(0);
    expect(fake.calls).toHaveLength(1);
    noResponse = false;
    expect(await runtime.service.generate(translation, options)).toMatchObject({
      kind: 'right',
    });
    expect(fake.calls).toHaveLength(2);
  } finally {
    close();
    jest.useRealTimers();
  }
});

test('từ chối output sai model hoặc phiên bản mà không ghi cache', async () => {
  const { database, close } = openTestDatabase();
  try {
    const fake = createFakeAiProvider(async request =>
      envelope(
        { ...request.metadata, model: 'other-model' },
        { translatedText: 'ignored' },
      ),
    );
    const runtime = await start(database, fake.provider);
    enable(runtime);
    expect(await runtime.service.generate(translation, options)).toEqual({
      kind: 'left',
      error: { code: 'invalidResponse' },
    });
    expect(
      (await database.execute('SELECT cache_key FROM ai_cache')).rows,
    ).toHaveLength(0);
  } finally {
    close();
  }
});

test('bỏ kết quả khi tắt AI giữa yêu cầu', async () => {
  const { database, close } = openTestDatabase();
  try {
    let notify = () => {};
    const started = new Promise<void>(resolve => {
      notify = resolve;
    });
    let complete: (result: AiResult<unknown>) => void = () => {};
    const fake = createFakeAiProvider(async () => {
      notify();
      return new Promise(resolve => {
        complete = resolve;
      });
    });
    const runtime = await start(database, fake.provider);
    enable(runtime);
    const result = runtime.service.generate(translation, options);
    await started;
    runtime.access.aiEnabled = false;
    complete(envelope(metadata, { translatedText: 'Mưa' }));
    expect(await result).toEqual({ kind: 'left', error: { code: 'disabled' } });
    expect(
      (await database.execute('SELECT cache_key FROM ai_cache')).rows,
    ).toHaveLength(0);
  } finally {
    close();
  }
});

test('hủy người gọi cuối cùng sẽ hủy provider và bỏ late response', async () => {
  const { database, close } = openTestDatabase();
  try {
    let notify: (signal: AbortSignal) => void = () => {};
    const started = new Promise<AbortSignal>(resolve => {
      notify = resolve;
    });
    let complete: (result: AiResult<unknown>) => void = () => {};
    const fake = createFakeAiProvider(async (_, signal) => {
      notify(signal);
      return new Promise(resolve => {
        complete = resolve;
      });
    });
    const runtime = await start(database, fake.provider);
    enable(runtime);
    const controller = new AbortController();
    const result = runtime.service.generate(translation, {
      ...options,
      signal: controller.signal,
    });
    const providerSignal = await started;
    controller.abort();
    expect(await result).toEqual({
      kind: 'left',
      error: { code: 'cancelled' },
    });
    expect(providerSignal.aborted).toBe(true);
    complete(envelope(metadata, { translatedText: 'Mưa' }));
    expect(
      (await database.execute('SELECT cache_key FROM ai_cache')).rows,
    ).toHaveLength(0);
  } finally {
    close();
  }
});

test('dịch hàng loạt translateBatch kiểm tra cấu trúc đầu vào và đầu ra', async () => {
  const { database, close } = openTestDatabase();
  try {
    const fake = createFakeAiProvider(async request =>
      envelope(request.metadata, {
        translations: [
          { id: 's1', translatedText: 'Câu một.' },
          { id: 's2', translatedText: 'Câu hai.' },
        ],
      }),
    );
    const runtime = await start(database, fake.provider);
    enable(runtime);

    const batchCall = {
      task: 'translateBatch',
      input: {
        items: [
          { id: 's1', text: 'First sentence.' },
          { id: 's2', text: 'Second sentence.' },
        ],
        sourceLanguage: 'en',
        targetLanguage: 'vi',
      },
    } satisfies AiRequest<'translateBatch'>;

    const first = await runtime.service.generate(batchCall, options);
    expect(first).toEqual({
      kind: 'right',
      value: {
        task: 'translateBatch',
        metadata,
        output: {
          translations: [
            { id: 's1', translatedText: 'Câu một.' },
            { id: 's2', translatedText: 'Câu hai.' },
          ],
        },
        source: 'provider',
      },
    });
    expect(fake.calls).toHaveLength(1);

    expect(
      await runtime.service.generate(
        {
          task: 'translateBatch',
          input: {
            items: [],
            sourceLanguage: 'en',
            targetLanguage: 'vi',
          },
        },
        options,
      ),
    ).toEqual({ kind: 'left', error: { code: 'invalidInput' } });
  } finally {
    close();
  }
});
