import type {
  PronunciationDetails,
  PronunciationPhone,
} from '@/domain/entities/pronunciation/pronunciation';

export type PronunciationDisplayBand =
  | 'clear'
  | 'practice'
  | 'attention'
  | 'unknown';
export type PronunciationDisplayThresholds = {
  clear: number;
  practice: number;
};

/** Display thresholds require separate calibration/owner approval. Without it,
 * a numeric probability remains a number, not a categorical pronunciation error.
 */
export function pronunciationBand(
  score: number | null,
  thresholds: PronunciationDisplayThresholds | null,
): PronunciationDisplayBand {
  if (
    score === null ||
    !thresholds ||
    !Number.isFinite(score) ||
    score < 0 ||
    score > 100 ||
    !Number.isFinite(thresholds.practice) ||
    !Number.isFinite(thresholds.clear) ||
    thresholds.practice < 0 ||
    thresholds.clear > 100 ||
    thresholds.practice >= thresholds.clear
  )
    return 'unknown';
  return score >= thresholds.clear
    ? 'clear'
    : score >= thresholds.practice
    ? 'practice'
    : 'attention';
}

/** Stable error index is the flattened phone ordinal within this immutable
 * Assessment (not a text search or position in the currently selected word).
 * Unknown probabilities cannot be promoted to substitutions or omissions.
 */
export function pronunciationEvidence(
  details: PronunciationDetails,
  errorIndex: number,
): {
  wordIndex: number;
  phoneIndex: number;
  phone: PronunciationPhone;
  word: PronunciationDetails['words'][number];
} | null {
  if (!Number.isSafeInteger(errorIndex) || errorIndex < 0 || errorIndex >= 400)
    return null;
  let offset = 0;
  for (let wordIndex = 0; wordIndex < details.words.length; wordIndex++) {
    const word = details.words[wordIndex];
    if (errorIndex < offset + word.phones.length)
      return {
        wordIndex,
        phoneIndex: errorIndex - offset,
        phone: word.phones[errorIndex - offset],
        word,
      };
    offset += word.phones.length;
  }
  return null;
}
export function canSavePronunciationEvidence(phone: PronunciationPhone) {
  return (
    phone.score !== null &&
    (phone.kind === 'omission' ||
      (phone.kind === 'substitution' && !!phone.observed))
  );
}

/** Projects only confirmed acoustic issue kinds to the existing F07 snapshot.
 * No score threshold is used; no Assessment is mutated and no ReviewCard created.
 * The explanatory snapshot preserves the exact expected/observed IPA, original
 * word span and scoring version after model/guidance changes.
 */
export function pronunciationMistake(
  details: PronunciationDetails,
  errorIndex: number,
) {
  const evidence = pronunciationEvidence(details, errorIndex);
  if (!evidence || !canSavePronunciationEvidence(evidence.phone)) return null;
  const { word, phone } = evidence;
  return {
    type: 'pronunciation' as const,
    original: word.text,
    correction: `/${phone.expected}/`,
    explanation: [
      `${word.text} [${word.startUtf16},${word.endUtf16})`,
      phone.kind === 'omission'
        ? `Âm kỳ vọng /${phone.expected}/: engine ghi nhận thiếu âm.`
        : `Âm kỳ vọng /${phone.expected}/, âm ghi nhận /${phone.observed}/: engine ghi nhận thay âm.`,
      `Nguồn acoustic: ${details.engineVersion}; ${details.artifactVersion}; ${details.scoringVersion}; ${details.locale}.`,
      'Điểm chỉ tham khảo. Hãy nghe lại bản ghi và so sánh với câu mẫu.',
    ].join('\n'),
  };
}

/** Coverage refers to returned evidence, including null/OOV words. It does not
 * imply that unreturned words or every instant of the recording were assessed.
 */
export function pronunciationCoverage(details: PronunciationDetails) {
  const phones = details.words.flatMap(word => word.phones);
  return {
    words: details.words.filter(word => word.score !== null).length,
    totalWords: details.words.length,
    phones: phones.filter(phone => phone.score !== null).length,
    totalPhones: phones.length,
  };
}
