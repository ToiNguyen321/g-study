import type {
  PronunciationDetails,
  PronunciationResult,
} from '@/domain/entities/pronunciation/pronunciation';
import {
  pronunciationFailure,
  pronunciationMaxResultBytes,
  pronunciationMaxTextLength,
} from '@/domain/entities/pronunciation/pronunciation';
import { utf8Bytes } from '@/domain/use-cases/ai/validation';
import { parsePronunciationDetails } from '@/domain/use-cases/pronunciation/validation';

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const unit = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 1;
const seconds = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Converts pinned C++ ToJson evidence, using the exact target passed to that
 * scorer. char_span is in Unicode code points, never a substring search. Target
 * creation/equivalence belongs to the native frontend; this mapper is not G2P.
 * Sentence acceptance probability is not an expert accuracy/overall head.
 */
export function mapPronunciadaResult(input: {
  json: string;
  target: unknown;
  referenceText: string;
  durationMs: number;
  engineVersion: string;
  artifactVersion: string;
  scoringVersion: string;
}): PronunciationResult<PronunciationDetails> {
  try {
    if (
      input.referenceText.length > pronunciationMaxTextLength ||
      utf8Bytes(input.json) > pronunciationMaxResultBytes
    )
      return pronunciationFailure('invalidResult');
    const raw: unknown = JSON.parse(input.json);
    const target = input.target;
    if (
      !record(raw) ||
      raw.error !== undefined ||
      !record(target) ||
      target.format !== 'pronunciada-target' ||
      target.version !== 1 ||
      target.lang !== 'en' ||
      target.text !== input.referenceText ||
      !Array.isArray(target.words) ||
      !Array.isArray(raw.words) ||
      target.words.length !== raw.words.length ||
      !Array.isArray(raw.warnings) ||
      !raw.warnings.every(warning => typeof warning === 'string')
    )
      return pronunciationFailure('invalidResult');
    // The upstream scorer returns zero scores for silence/no speech. Those are
    // invalid assessment input, not evidence that a learner pronounced everything wrong.
    if (
      raw.warnings.some(
        warning =>
          warning === 'audio is silent' ||
          warning.startsWith('audio is very short (') ||
          warning ===
            "none of the text's sounds was heard (noise or silence); all scores are 0",
      )
    )
      return pronunciationFailure('insufficientAudio');
    if (
      !record(raw.scores) ||
      !unit(raw.scores.total) ||
      !unit(raw.scores.accuracy)
    )
      return pronunciationFailure('invalidResult');
    const codePointOffsets = [0];
    let offset = 0;
    for (const point of input.referenceText) {
      offset += point.length;
      codePointOffsets.push(offset);
    }
    const words: PronunciationDetails['words'] = [];
    let unalignedPhoneTiming = false;
    for (let index = 0; index < raw.words.length; index++) {
      const word: unknown = raw.words[index];
      const expected: unknown = target.words[index];
      if (
        !record(word) ||
        !record(expected) ||
        word.text !== expected.text ||
        !Array.isArray(expected.char_span) ||
        expected.char_span.length !== 2 ||
        !Array.isArray(word.phones) ||
        !unit(word.prob) ||
        typeof word.omitted !== 'boolean' ||
        !seconds(word.start) ||
        !seconds(word.end)
      )
        return pronunciationFailure('invalidResult');
      if (!Array.isArray(expected.syllables))
        return pronunciationFailure('invalidResult');
      const expectedPhones: string[] = [];
      for (const syllable of expected.syllables) {
        if (!record(syllable) || !Array.isArray(syllable.phones))
          return pronunciationFailure('invalidResult');
        for (const phone of syllable.phones) {
          if (!record(phone) || typeof phone.ipa !== 'string')
            return pronunciationFailure('invalidResult');
          expectedPhones.push(phone.ipa);
        }
      }
      if (
        expectedPhones.length !== word.phones.length ||
        word.phones.some(
          (phone, phoneIndex) =>
            !record(phone) || phone.ipa !== expectedPhones[phoneIndex],
        )
      )
        return pronunciationFailure('invalidResult');
      const [start, end]: unknown[] = expected.char_span;
      if (
        typeof start !== 'number' ||
        typeof end !== 'number' ||
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start < 0 ||
        end <= start ||
        end >= codePointOffsets.length ||
        typeof expected.text !== 'string' ||
        (expected.uncertain !== undefined &&
          typeof expected.uncertain !== 'boolean') ||
        (expected.oov !== undefined && typeof expected.oov !== 'boolean')
      )
        return pronunciationFailure('invalidResult');
      const uncertain = expected.uncertain === true || expected.oov === true;
      const phones: PronunciationDetails['words'][number]['phones'] = [];
      for (const phone of word.phones) {
        if (
          !record(phone) ||
          typeof phone.ipa !== 'string' ||
          !unit(phone.prob) ||
          !seconds(phone.start) ||
          !seconds(phone.end) ||
          phone.end < phone.start ||
          phone.end * 1000 > input.durationMs
        )
          return pronunciationFailure('invalidResult');
        // The pinned lattice emits a zero-length location for an unaligned
        // phone, sometimes at the next word. That is not an acoustic interval.
        // Preserve its real probability, omit optional timing instead of
        // clamping it into the parent word or discarding the entire assessment.
        const hasInterval = phone.end > phone.start;
        if (!hasInterval) unalignedPhoneTiming = true;
        phones.push({
          expected: phone.ipa,
          score: uncertain ? null : phone.prob * 100,
          rawProbability: uncertain ? null : phone.prob,
          ...(hasInterval
            ? { startMs: phone.start * 1000, endMs: phone.end * 1000 }
            : {}),
          // No observed phoneme identity is returned by this engine. A weak
          // expected-phone probability cannot prove substitution or omission.
          kind: 'unknown',
        });
      }
      words.push({
        text: expected.text,
        startUtf16: codePointOffsets[start],
        endUtf16: codePointOffsets[end],
        startMs: word.start * 1000,
        endMs: word.end * 1000,
        score: uncertain || !phones.length ? null : word.prob * 100,
        rawProbability: uncertain || !phones.length ? null : word.prob,
        phones,
      });
    }
    if (words.every(word => word.score === null))
      return pronunciationFailure('unsupportedText');
    const details = parsePronunciationDetails(
      {
        version: 1,
        engineVersion: input.engineVersion,
        artifactVersion: input.artifactVersion,
        scoringVersion: input.scoringVersion,
        locale: 'en-US',
        durationMs: input.durationMs,
        rawScores: {
          overall: raw.scores.total,
          accuracy: raw.scores.accuracy,
          scale: 'unit-interval',
          overallMetric: 'scores.total',
          accuracyMetric: 'scores.accuracy',
        },
        words,
        // Warnings may contain target words. Persist stable limitation identifiers only.
        limitations: [
          ...(unalignedPhoneTiming ? ['unalignedPhoneTiming'] : []),
          ...(raw.warnings.length ? ['upstreamWarnings'] : []),
          ...(words.some(word => word.score === null)
            ? ['uncertainTarget']
            : []),
        ],
      },
      input.referenceText,
      input.durationMs,
    );
    return details
      ? { kind: 'right', value: details }
      : pronunciationFailure('invalidResult');
  } catch {
    return pronunciationFailure('invalidResult');
  }
}
