import type {
  PronunciationDetails,
  PronunciationPhone,
  PronunciationWord,
} from '@/domain/entities/pronunciation/pronunciation';
import { pronunciationMaxResultBytes } from '@/domain/entities/pronunciation/pronunciation';
import { utf8Bytes } from '@/domain/use-cases/ai/validation';

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const unit = (value: unknown): value is number =>
  finite(value) && value >= 0 && value <= 1;
const boundedText = (value: unknown, max: number): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= max &&
  !/[\u0000-\u001f\u007f]/.test(value);
const keys = (value: Record<string, unknown>, allowed: string[]) =>
  Object.keys(value).every(key => allowed.includes(key));

function validScore(score: unknown, raw: unknown) {
  return (
    (score === null && raw === null) ||
    (unit(raw) &&
      finite(score) &&
      score >= 0 &&
      score <= 100 &&
      Math.abs(score - raw * 100) < 0.00001)
  );
}
function validTime(value: Record<string, unknown>, duration: number) {
  if (value.startMs === undefined && value.endMs === undefined) return true;
  return (
    finite(value.startMs) &&
    finite(value.endMs) &&
    value.startMs >= 0 &&
    value.endMs >= value.startMs &&
    value.endMs <= duration
  );
}
function boundary(text: string, offset: number) {
  const before = text.charCodeAt(offset - 1);
  const after = text.charCodeAt(offset);
  return !(
    before >= 0xd800 &&
    before <= 0xdbff &&
    after >= 0xdc00 &&
    after <= 0xdfff
  );
}

/** Validates bounded v1 evidence against the immutable prompt and actual recording
 * duration. Rejects unsupported fields, invalid scales, surrogate splits, overlap,
 * fabricated probability mapping and timestamps outside their parent word. No clamping.
 */
export function parsePronunciationDetails(
  value: unknown,
  referenceText: string,
  recordingDurationMs: number,
): PronunciationDetails | null {
  try {
    if (
      !record(value) ||
      utf8Bytes(JSON.stringify(value)) > pronunciationMaxResultBytes ||
      !keys(value, [
        'version',
        'engineVersion',
        'artifactVersion',
        'scoringVersion',
        'locale',
        'durationMs',
        'rawScores',
        'words',
        'limitations',
      ]) ||
      value.version !== 1 ||
      value.locale !== 'en-US' ||
      !boundedText(value.engineVersion, 128) ||
      !boundedText(value.artifactVersion, 128) ||
      !boundedText(value.scoringVersion, 128) ||
      !finite(value.durationMs) ||
      !Number.isSafeInteger(value.durationMs) ||
      value.durationMs <= 0 ||
      value.durationMs > 60_000 ||
      !finite(recordingDurationMs) ||
      Math.abs(value.durationMs - recordingDurationMs) > 250 ||
      !record(value.rawScores) ||
      !keys(value.rawScores, [
        'overall',
        'accuracy',
        'scale',
        'overallMetric',
        'accuracyMetric',
      ]) ||
      !unit(value.rawScores.overall) ||
      !unit(value.rawScores.accuracy) ||
      value.rawScores.scale !== 'unit-interval' ||
      value.rawScores.overallMetric !== 'scores.total' ||
      value.rawScores.accuracyMetric !== 'scores.accuracy' ||
      !Array.isArray(value.words) ||
      value.words.length === 0 ||
      value.words.length > 80 ||
      !Array.isArray(value.limitations) ||
      value.limitations.length > 32 ||
      !value.limitations.every(item => boundedText(item, 256))
    )
      return null;
    const words: PronunciationWord[] = [];
    let previousOffset = 0;
    let previousTime = 0;
    let totalPhones = 0;
    for (const word of value.words) {
      if (
        !record(word) ||
        !keys(word, [
          'startUtf16',
          'endUtf16',
          'text',
          'startMs',
          'endMs',
          'score',
          'rawProbability',
          'phones',
        ]) ||
        !finite(word.startUtf16) ||
        !finite(word.endUtf16) ||
        !Number.isSafeInteger(word.startUtf16) ||
        !Number.isSafeInteger(word.endUtf16) ||
        word.startUtf16 < previousOffset ||
        word.endUtf16 <= word.startUtf16 ||
        word.endUtf16 > referenceText.length ||
        !boundary(referenceText, word.startUtf16) ||
        !boundary(referenceText, word.endUtf16) ||
        referenceText.slice(word.startUtf16, word.endUtf16) !== word.text ||
        !boundedText(word.text, 200) ||
        !validScore(word.score, word.rawProbability) ||
        !validTime(word, value.durationMs) ||
        !Array.isArray(word.phones) ||
        word.phones.length > 80 ||
        (word.phones.length === 0 && word.score !== null) ||
        (finite(word.startMs) && word.startMs < previousTime)
      )
        return null;
      const phones: PronunciationPhone[] = [];
      let previousPhoneTime = finite(word.startMs) ? word.startMs : 0;
      for (const phone of word.phones) {
        if (
          !record(phone) ||
          !keys(phone, [
            'expected',
            'observed',
            'score',
            'rawProbability',
            'startMs',
            'endMs',
            'kind',
          ]) ||
          !boundedText(phone.expected, 64) ||
          (phone.observed !== undefined && !boundedText(phone.observed, 64)) ||
          typeof phone.kind !== 'string' ||
          !['matched', 'substitution', 'omission', 'unknown'].includes(
            phone.kind,
          ) ||
          !validScore(phone.score, phone.rawProbability) ||
          !validTime(phone, value.durationMs) ||
          (finite(phone.startMs) && phone.startMs < previousPhoneTime) ||
          (finite(phone.endMs) &&
            finite(word.endMs) &&
            phone.endMs > word.endMs)
        )
          return null;
        // No unknown object is returned wholesale; raw logits or extra native fields cannot leak into storage.
        phones.push({
          expected: phone.expected,
          ...(typeof phone.observed === 'string'
            ? { observed: phone.observed }
            : {}),
          score: finite(phone.score) ? phone.score : null,
          rawProbability: unit(phone.rawProbability)
            ? phone.rawProbability
            : null,
          ...(finite(phone.startMs) && finite(phone.endMs)
            ? { startMs: phone.startMs, endMs: phone.endMs }
            : {}),
          kind:
            phone.kind === 'matched' ||
            phone.kind === 'substitution' ||
            phone.kind === 'omission'
              ? phone.kind
              : 'unknown',
        });
        if (finite(phone.endMs)) previousPhoneTime = phone.endMs;
      }
      totalPhones += phones.length;
      if (totalPhones > 400) return null;
      words.push({
        startUtf16: word.startUtf16,
        endUtf16: word.endUtf16,
        text: word.text,
        score: finite(word.score) ? word.score : null,
        rawProbability: unit(word.rawProbability) ? word.rawProbability : null,
        ...(finite(word.startMs) && finite(word.endMs)
          ? { startMs: word.startMs, endMs: word.endMs }
          : {}),
        phones,
      });
      previousOffset = word.endUtf16;
      if (finite(word.endMs)) previousTime = word.endMs;
    }
    if (!totalPhones) return null;
    return {
      version: 1,
      engineVersion: value.engineVersion,
      artifactVersion: value.artifactVersion,
      scoringVersion: value.scoringVersion,
      locale: 'en-US',
      durationMs: value.durationMs,
      rawScores: {
        overall: value.rawScores.overall,
        accuracy: value.rawScores.accuracy,
        scale: 'unit-interval',
        overallMetric: 'scores.total',
        accuracyMetric: 'scores.accuracy',
      },
      words,
      limitations: value.limitations,
    };
  } catch {
    return null;
  }
}
