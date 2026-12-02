import type {
  AiInputs,
  AiMetadata,
  AiResult,
  AiTask,
  CacheableAiTask,
} from '@/domain/entities/ai/ai';

export type ProviderRequest = {
  [K in AiTask]: { task: K; input: AiInputs[K]; metadata: AiMetadata };
}[AiTask];

export interface AiProvider {
  /** Returns an untrusted envelope; the application validates its provenance and output. */
  generate(
    request: ProviderRequest,
    signal: AbortSignal,
  ): Promise<AiResult<unknown>>;
}

export interface AiCache {
  get(
    task: CacheableAiTask,
    key: string,
    schemaVersion: number,
  ): Promise<AiResult<unknown>>;
  put(
    task: CacheableAiTask,
    key: string,
    schemaVersion: number,
    payload: unknown,
  ): Promise<AiResult<void>>;
}

/** Receives only an opaque configuration ID and supplies an ephemeral Authorization header. */
export interface AiCredentialSource {
  readAuthorization(
    configId: string,
    signal: AbortSignal,
  ): Promise<string | null>;
}

/** Produces a lowercase 64-character SHA-256 digest of UTF-8 text. */
export type AiDigest = (text: string) => Promise<string>;
