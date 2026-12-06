import type { OfflineModelId } from '@/domain/entities/audio/offline-tts';

/** Neutral display names; provider/cache identifiers remain unchanged. */
export const offlineModelLabels = {
  NanoInt8: 'Nano INT8',
  Nano: 'Nano',
  Micro: 'Micro',
  Mini: 'Mini',
} satisfies Record<OfflineModelId, string>;
