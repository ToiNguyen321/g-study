import type {
  OfflineTranslationRuntime,
  OfflineTranslationResult,
  OfflineTranslationStatus,
} from '@/domain/services/offline-translation';

/** Synthetic SDK boundary; no model, external service, user text or network is used. */
export function fakeOfflineTranslation() {
  let generation = 0;
  const runtime = {
    available: true,
    operation: () => null,
    subscribe: () => () => {},
    cacheGeneration: () => generation,
    status: jest.fn<
      Promise<OfflineTranslationResult<OfflineTranslationStatus>>,
      []
    >(async () => ({
      kind: 'right',
      value: {
        supported: true,
        ready: true,
        model: 'fixture-sdk:vi:revision-unknown',
      },
    })),
    download: jest.fn(
      async () => ({ kind: 'right', value: undefined } as const),
    ),
    remove: jest.fn(async () => ({ kind: 'right', value: undefined } as const)),
    translate: jest.fn<
      ReturnType<OfflineTranslationRuntime['translate']>,
      Parameters<OfflineTranslationRuntime['translate']>
    >(async input => ({ kind: 'right', value: `Translated: ${input.text}` })),
  } satisfies OfflineTranslationRuntime;
  return {
    runtime,
    changeModel: () => {
      generation++;
    },
  };
}
