import type { TranslationKey } from '@/locales/i18n';
import type { PronunciationDisplayBand } from '@/domain/use-cases/pronunciation/feedback';
import { pronunciationBand } from '@/domain/use-cases/pronunciation/feedback';

// Owner approved the display bands on 2026-12-07. These are UI hints only;
// they neither classify an acoustic error nor enable T26 inference.
export const pronunciationDisplayThresholds = { clear: 80, practice: 60 };
export const bandLabels = {
  clear: 'pronunciation.band.clear',
  practice: 'pronunciation.band.practice',
  attention: 'pronunciation.band.attention',
  unknown: 'pronunciation.band.unknown',
} satisfies Record<PronunciationDisplayBand, TranslationKey>;
export const displayBand = (score: number | null) =>
  pronunciationBand(score, pronunciationDisplayThresholds);
