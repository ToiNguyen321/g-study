import type { AiLimits } from '@/domain/entities/ai/ai';
import type { ProviderRequest } from '@/domain/services/ai/ports';
import { createGatewayProvider } from '@/infrastructure/ai/gateway-provider';
import type {
  GatewayFetch,
  GatewayOptions,
} from '@/infrastructure/ai/gateway-provider';

const limits: AiLimits = {
  maxStringLength: 120,
  maxRequestBytes: 1_200,
  maxResponseBytes: 1_200,
  maxItems: 5,
  maxAudioBytes: 64,
  timeoutMs: 2_000,
};
const metadata = {
  provider: 'fixture',
  model: 'fixture-model',
  schemaVersion: 1,
  promptVersion: 'fixture-1',
};
const request = {
  task: 'translate',
  input: { text: 'Rain', sourceLanguage: 'en', targetLanguage: 'vi' },
  metadata,
} satisfies ProviderRequest;

function bodyFor(text: string) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
}

function unreadBody() {
  const body = bodyFor('ignored');
  return { body, read: jest.spyOn(body, 'getReader') };
}

function response(
  url: string,
  overrides: Partial<Awaited<ReturnType<GatewayFetch>>> = {},
) {
  return {
    url,
    status: 200,
    redirected: false,
    headers: {
      get: (key: string) =>
        key === 'content-type' ? 'application/json; charset=utf-8' : null,
    },
    body: bodyFor(
      JSON.stringify({ metadata, output: { translatedText: 'Mưa' } }),
    ),
    ...overrides,
  };
}

function setup(overrides: Partial<GatewayOptions> = {}) {
  const readAuthorization = jest.fn(async () => 'Fixture dummy');
  const transport = jest.fn<ReturnType<GatewayFetch>, Parameters<GatewayFetch>>(
    async url => response(url),
  );
  const config: GatewayOptions = {
    configId: 'fixture-config',
    baseUrl: 'https://gateway.example.test',
    routes: { translate: '/configured/translation' },
    limits,
    credentials: { readAuthorization },
    fetch: transport,
    requestId: () => 'request-fixture-01',
    ...overrides,
  };
  return {
    provider: createGatewayProvider(config),
    readAuthorization,
    transport,
  };
}

test('gửi POST HTTPS đúng origin, chỉ gửi dữ liệu tác vụ và gắn credential theo cấu hình', async () => {
  const { provider, transport, readAuthorization } = setup();
  const signal = new AbortController().signal;
  const withExtra = {
    ...request,
    input: { ...request.input, unrelated: 'private fixture' },
  };
  const result = await provider.generate(withExtra, signal);
  expect(result).toMatchObject({
    kind: 'right',
    value: { output: { translatedText: 'Mưa' } },
  });
  expect(readAuthorization).toHaveBeenCalledWith('fixture-config', signal);
  expect(transport).toHaveBeenCalledTimes(1);
  const [url, sent] = transport.mock.calls[0];
  expect(url).toBe('https://gateway.example.test/configured/translation');
  expect(sent).toMatchObject({
    method: 'POST',
    headers: {
      Authorization: 'Fixture dummy',
      'X-Request-Id': 'request-fixture-01',
    },
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
    signal,
  });
  expect(JSON.parse(sent.body)).toEqual({ input: request.input, metadata });
  expect(sent.body).not.toContain('Fixture dummy');
});

test.each([
  { baseUrl: 'http://gateway.example.test' },
  { baseUrl: 'https://user:password@gateway.example.test' },
  { routes: { translate: '//third-party.example.test' } },
  { routes: { translate: '/\\third-party.example.test' } },
  { routes: { translate: '/path?use=client-data' } },
])('từ chối URL không hợp lệ trước khi đọc credential %j', async overrides => {
  const { provider, readAuthorization, transport } = setup(overrides);
  expect(
    await provider.generate(request, new AbortController().signal),
  ).toEqual({ kind: 'left', error: { code: 'notConfigured' } });
  expect(readAuthorization).not.toHaveBeenCalled();
  expect(transport).not.toHaveBeenCalled();
});

test('chặn tác vụ audio, credential trống và response đã đổi origin', async () => {
  const missing = setup({
    credentials: { readAuthorization: async () => null },
  });
  expect(
    await missing.provider.generate(request, new AbortController().signal),
  ).toEqual({ kind: 'left', error: { code: 'unauthorized' } });
  expect(missing.transport).not.toHaveBeenCalled();

  const { provider, transport, readAuthorization } = setup();
  expect(
    await provider.generate(
      {
        task: 'synthesize',
        input: {
          text: 'Rain',
          voice: 'fixture',
          locale: 'en-US',
          settings: {},
        },
        metadata,
      },
      new AbortController().signal,
    ),
  ).toEqual({ kind: 'left', error: { code: 'unsupported' } });
  expect(readAuthorization).not.toHaveBeenCalled();
  const { body, read } = unreadBody();
  transport.mockResolvedValueOnce(
    response('https://another.example.test', {
      redirected: true,
      body,
    }),
  );
  expect(
    await provider.generate(request, new AbortController().signal),
  ).toEqual({ kind: 'left', error: { code: 'unavailable' } });
  expect(read).not.toHaveBeenCalled();
});

test.each([
  [401, 'unauthorized'],
  [403, 'unauthorized'],
  [413, 'payloadTooLarge'],
  [422, 'invalidInput'],
  [429, 'quota'],
  [503, 'unavailable'],
  [504, 'timeout'],
] as const)(
  'ánh xạ HTTP %s thành %s mà không đọc hoặc trả nội dung lỗi',
  async (status, code) => {
    const { provider, transport } = setup();
    const { body, read } = unreadBody();
    transport.mockImplementationOnce(async url =>
      response(url, { status, body }),
    );
    expect(
      await provider.generate(request, new AbortController().signal),
    ).toEqual({ kind: 'left', error: { code } });
    expect(read).not.toHaveBeenCalled();
  },
);

test('từ chối MIME, kích thước hoặc JSON không hợp lệ', async () => {
  const { provider, transport } = setup();
  const { body, read } = unreadBody();
  const signal = new AbortController().signal;
  transport.mockImplementationOnce(async url =>
    response(url, {
      headers: {
        get: key =>
          key === 'content-type'
            ? 'application/json'
            : String(limits.maxResponseBytes + 1),
      },
      body,
    }),
  );
  transport.mockImplementationOnce(async url =>
    response(url, {
      headers: { get: () => 'text/html' },
      body,
    }),
  );
  for (let i = 0; i < 2; i++) {
    expect(await provider.generate(request, signal)).toEqual({
      kind: 'left',
      error: { code: 'invalidResponse' },
    });
  }
  expect(read).not.toHaveBeenCalled();
  for (const text of ['🙂'.repeat(400), '{bad JSON']) {
    transport.mockImplementationOnce(async url =>
      response(url, { body: bodyFor(text) }),
    );
    expect(await provider.generate(request, signal)).toEqual({
      kind: 'left',
      error: { code: 'invalidResponse' },
    });
  }
});

test('đếm byte khi đọc stream và hủy sau khi vượt giới hạn dù thiếu Content-Length', async () => {
  const { provider, transport } = setup();
  const cancel = jest.fn();
  const chunks = [new Uint8Array(700), new Uint8Array(700)];
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks.shift();
      if (chunk) {
        controller.enqueue(chunk.fill(97));
      }
    },
    cancel,
  });
  transport.mockImplementationOnce(async url => response(url, { body }));
  expect(
    await provider.generate(request, new AbortController().signal),
  ).toEqual({ kind: 'left', error: { code: 'invalidResponse' } });
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(body.locked).toBe(false);
});

test('giữ nguyên UTF-8 khi một ký tự nằm ở hai chunk và từ chối byte lỗi', async () => {
  const { provider, transport } = setup();
  const json = new TextEncoder().encode(
    JSON.stringify({ metadata, output: { translatedText: 'Mưa 🙂' } }),
  );
  const breakAt = json.indexOf(0xf0) + 2;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(json.slice(0, breakAt));
      controller.enqueue(json.slice(breakAt));
      controller.close();
    },
  });
  const malformed = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(Uint8Array.of(0xff));
      controller.close();
    },
  });
  transport
    .mockImplementationOnce(async url => response(url, { body }))
    .mockImplementationOnce(async url => response(url, { body: malformed }));
  const signal = new AbortController().signal;
  expect(await provider.generate(request, signal)).toMatchObject({
    kind: 'right',
    value: { output: { translatedText: 'Mưa 🙂' } },
  });
  expect(await provider.generate(request, signal)).toEqual({
    kind: 'left',
    error: { code: 'invalidResponse' },
  });
});

test('hủy luồng đang đợi dữ liệu và từ chối transport không có stream', async () => {
  const { provider, transport } = setup();
  const cancel = jest.fn();
  let markReading = () => {};
  const reading = new Promise<void>(resolve => {
    markReading = resolve;
  });
  const body = new ReadableStream<Uint8Array>(
    { pull: markReading, cancel },
    { highWaterMark: 0 },
  );
  transport
    .mockImplementationOnce(async url => response(url, { body }))
    .mockImplementationOnce(async url => response(url, { body: null }));
  const controller = new AbortController();
  const pending = provider.generate(request, controller.signal);
  await reading;
  controller.abort();
  expect(await pending).toEqual({ kind: 'left', error: { code: 'cancelled' } });
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(body.locked).toBe(false);
  expect(
    await provider.generate(request, new AbortController().signal),
  ).toEqual({
    kind: 'left',
    error: { code: 'invalidResponse' },
  });
});
