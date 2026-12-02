import { aiFailure } from '@/domain/entities/ai/ai';
import type {
  AiFailureCode,
  AiLimits,
  AiResult,
  AiTask,
} from '@/domain/entities/ai/ai';
import type {
  AiCredentialSource,
  AiProvider,
} from '@/domain/services/ai/ports';
import {
  prepareProviderRequest,
  utf8Bytes,
  validateLimits,
  validateMetadata,
} from '@/domain/use-cases/ai/validation';

type TextTask = Exclude<AiTask, 'synthesize' | 'assessSpeaking'>;

type GatewayResponse = {
  status: number;
  url: string;
  redirected: boolean;
  headers: { get(name: string): string | null };
  body: ReadableStream<Uint8Array> | null;
};

type GatewayRequest = {
  method: 'POST';
  headers: Record<string, string>;
  body: string;
  signal: AbortSignal;
  redirect: 'error';
  credentials: 'omit';
  cache: 'no-store';
};

/** Transport must reject redirects before forwarding and expose unbuffered response bytes. */
export type GatewayFetch = (
  url: string,
  request: GatewayRequest,
) => Promise<GatewayResponse>;

export type GatewayOptions = {
  configId: string;
  baseUrl: string;
  routes: Partial<Record<TextTask, string>>;
  limits: AiLimits;
  credentials: AiCredentialSource;
  fetch: GatewayFetch;
  requestId: () => string;
};

function trustedEndpoint(baseUrl: string, path: string | undefined) {
  if (
    !path ||
    !path.startsWith('/') ||
    path.startsWith('//') ||
    /[\\\s]/.test(path)
  ) {
    return null;
  }
  try {
    const base = new URL(baseUrl);
    const url = new URL(path, base);
    return base.protocol === 'https:' &&
      base.hostname &&
      !base.username &&
      !base.password &&
      !base.search &&
      !base.hash &&
      url.origin === base.origin &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function responseCode(status: number): AiFailureCode {
  switch (status) {
    case 401:
    case 403:
      return 'unauthorized';
    case 429:
      return 'quota';
    case 413:
      return 'payloadTooLarge';
    case 400:
    case 422:
      return 'invalidInput';
    case 408:
    case 504:
      return 'timeout';
    default:
      return 'unavailable';
  }
}

async function readJson(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
  signal: AbortSignal,
): Promise<AiResult<unknown>> {
  const reader = body.getReader();
  const stop = () => {
    reader.cancel().catch(() => {});
  };
  signal.addEventListener('abort', stop, { once: true });
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const text: string[] = [];
    let bytes = 0;
    while (!signal.aborted) {
      const chunk = await reader.read();
      if (signal.aborted) {
        break;
      }
      if (chunk.done) {
        try {
          const value: unknown = JSON.parse(text.join('') + decoder.decode());
          return { kind: 'right', value };
        } catch {
          return aiFailure('invalidResponse');
        }
      }
      bytes += chunk.value.byteLength;
      if (bytes > maxBytes) {
        return aiFailure('invalidResponse');
      }
      if (chunk.value.byteLength > 0) {
        try {
          text.push(decoder.decode(chunk.value, { stream: true }));
        } catch {
          return aiFailure('invalidResponse');
        }
      }
    }
    return aiFailure('cancelled');
  } finally {
    signal.removeEventListener('abort', stop);
    reader.releaseLock();
  }
}

/** Builds a JSON gateway adapter for text operations. Credentials are read per request. */
export function createGatewayProvider(options: GatewayOptions): AiProvider {
  return {
    async generate(request, signal) {
      if (signal.aborted) {
        return aiFailure('cancelled');
      }
      if (request.task === 'synthesize' || request.task === 'assessSpeaking') {
        return aiFailure('unsupported');
      }
      if (
        !options.configId ||
        !validateLimits(options.limits) ||
        typeof TextDecoder !== 'function'
      ) {
        return aiFailure('notConfigured');
      }
      const url = trustedEndpoint(
        options.baseUrl,
        options.routes[request.task],
      );
      const requestId = options.requestId();
      if (!url || !/^[A-Za-z0-9_.-]{1,128}$/.test(requestId)) {
        return aiFailure('notConfigured');
      }

      const metadata = validateMetadata(request.metadata, options.limits);
      const prepared =
        metadata && prepareProviderRequest(request, metadata, options.limits);
      if (!prepared) {
        return aiFailure('invalidInput');
      }
      const body = JSON.stringify({
        input: prepared.input,
        metadata: prepared.metadata,
      });
      if (utf8Bytes(body) > options.limits.maxRequestBytes) {
        return aiFailure('payloadTooLarge');
      }

      let authorization: string | null;
      try {
        authorization = await options.credentials.readAuthorization(
          options.configId,
          signal,
        );
      } catch {
        return aiFailure(signal.aborted ? 'cancelled' : 'unauthorized');
      }
      if (signal.aborted) {
        return aiFailure('cancelled');
      }
      if (
        !authorization ||
        !/^[\x21-\x7e][\x20-\x7e]{0,8191}$/.test(authorization)
      ) {
        return aiFailure('unauthorized');
      }

      let response: GatewayResponse | undefined;
      try {
        response = await options.fetch(url, {
          method: 'POST',
          headers: {
            Authorization: authorization,
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Request-Id': requestId,
          },
          body,
          signal,
          redirect: 'error',
          credentials: 'omit',
          cache: 'no-store',
        });
        if (signal.aborted) {
          return aiFailure('cancelled');
        }
        if (response.redirected || response.url !== url) {
          return aiFailure('unavailable');
        }
        if (response.status < 200 || response.status >= 300) {
          return aiFailure(responseCode(response.status));
        }

        const mimeType = response.headers
          .get('content-type')
          ?.split(';', 1)[0]
          .trim()
          .toLowerCase();
        const length = response.headers.get('content-length');
        if (
          !response.body ||
          mimeType !== 'application/json' ||
          (length !== null &&
            (!/^\d+$/.test(length) ||
              Number(length) > options.limits.maxResponseBytes))
        ) {
          return aiFailure('invalidResponse');
        }
        return await readJson(
          response.body,
          options.limits.maxResponseBytes,
          signal,
        );
      } catch {
        return aiFailure(signal.aborted ? 'cancelled' : 'unavailable');
      } finally {
        if (response?.body && !response.body.locked) {
          response.body.cancel().catch(() => {});
        }
      }
    },
  };
}
