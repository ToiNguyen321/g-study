import type { LessonDefinition } from '@/domain/learning/content';
import type {
  DictionarySense,
  OfflineDictionary,
} from '@/domain/services/offline-dictionary';

export type ContextRequest = {
  term: string;
  context: string;
  start: number;
  end: number;
};
export type ContextBaselineResult =
  | {
      kind: 'catalog';
      sense: DictionarySense;
      exampleTranslation?: string;
      lessonId: string;
      lessonVersion: string;
    }
  | { kind: 'candidates'; senses: DictionarySense[] }
  | { kind: 'insufficient' | 'invalidInput' | 'cancelled' | 'unavailable' };

const words = (s: string) => s.toLowerCase().match(/[a-z]+(?:'[a-z]+)*/g) ?? [];
const normalize = (s: string) => s.normalize('NFC').trim().toLowerCase();

/** A lexical baseline orders existing senses by example/context word overlap.
 * It is not a WSD confidence or a correctness score and never selects a sense.
 * Candidate meanings/IPA/provenance are copied intact from T18.
 */
export function rankDictionaryCandidates(
  context: string,
  senses: readonly DictionarySense[],
): DictionarySense[] {
  const tokens = new Set(words(context));
  return senses
    .slice(0, 50)
    .map((sense, index) => ({
      sense,
      index,
      overlap: new Set(
        words(sense.example ?? '').filter(word => tokens.has(word)),
      ).size,
    }))
    .sort((a, b) => b.overlap - a.overlap || a.index - b.index)
    .map(item => ({ ...item.sense }));
}

/** Matches only a validated, scope-owned T21 snapshot supplied by its repository.
 * Exact sentence and sourceSegmentId are required. Repeated target occurrences
 * are ambiguous because the catalog has no target-span annotation: abstain.
 * An arbitrary user's article must never be passed as a catalog snapshot.
 */
function catalogContextMeaning(
  input: ContextRequest,
  lesson: LessonDefinition | null,
): Extract<ContextBaselineResult, { kind: 'catalog' }> | null {
  if (
    !lesson ||
    !['approved', 'ai-reviewed'].includes(lesson.provenance.review)
  )
    return null;
  const segments = lesson.translations.filter(
    segment =>
      segment.source === input.context &&
      lesson.sourceText.slice(segment.start, segment.end) === segment.source,
  );
  if (segments.length !== 1 || !segments[0].id) return null;
  const segment = segments[0];
  const target = normalize(input.term);
  const first = normalize(input.context).indexOf(target);
  if (
    first < 0 ||
    normalize(input.context).indexOf(target, first + target.length) >= 0
  )
    return null;
  const matches = lesson.words.filter(
    word =>
      word.sourceSegmentId === segment.id && normalize(word.term) === target,
  );
  if (matches.length !== 1) return null;
  const word = matches[0];
  return {
    kind: 'catalog',
    lessonId: lesson.id,
    lessonVersion: lesson.version,
    sense: {
      id: `${lesson.id}:${lesson.version}:${segment.id}:${word.term}`,
      meaning: word.meaning,
      phonetic: word.phonetic,
      partOfSpeech: word.partOfSpeech,
      example: word.example,
      source: word.sourceAttribution ?? lesson.provenance.attribution,
    },
    exampleTranslation: word.exampleTranslation,
  };
}

/** Zero-weight development baseline: exact editorial context first, otherwise
 * dictionary candidates only. No model, network, DB mutation, grading, automatic
 * save or global cache. Caller owns profile/source generation and cancellation.
 */
export async function explainContextBaseline(
  input: ContextRequest,
  dictionary: OfflineDictionary,
  lesson: LessonDefinition | null,
  signal: AbortSignal,
): Promise<ContextBaselineResult> {
  if (signal.aborted) return { kind: 'cancelled' };
  if (
    !input.term.trim() ||
    input.term.length > 200 ||
    !input.context.trim() ||
    input.context.length > 2000 ||
    !Number.isSafeInteger(input.start) ||
    !Number.isSafeInteger(input.end) ||
    input.start < 0 ||
    input.end <= input.start ||
    input.end > input.context.length ||
    input.context.slice(input.start, input.end) !== input.term
  )
    return { kind: 'invalidInput' };
  const editorial = catalogContextMeaning(input, lesson);
  if (editorial) return editorial;
  try {
    const result = await dictionary.lookup(input.term, signal);
    if (signal.aborted) return { kind: 'cancelled' };
    if (result.kind === 'missing') return { kind: 'insufficient' };
    if (result.kind !== 'match') return { kind: 'unavailable' };
    return {
      kind: 'candidates',
      senses: rankDictionaryCandidates(input.context, result.senses),
    };
  } catch {
    return { kind: signal.aborted ? 'cancelled' : 'unavailable' };
  }
}
