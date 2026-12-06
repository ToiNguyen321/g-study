import type {
  SampleAudioAsset,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import type { MaterialAudioProgress } from './play-material';

export type AlignmentSentence = { id: string; text: string };
export type AlignedWord = { text: string; startMs: number; endMs: number };
export type SentenceCue = { segmentId: string; startMs: number; endMs: number };
/** Canonical speech text only; Reader text and Gemini requests remain unchanged. */
export function normalizeAlignmentText(text: string): string {
  const ones = [
    'zero',
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
    'ten',
    'eleven',
    'twelve',
    'thirteen',
    'fourteen',
    'fifteen',
    'sixteen',
    'seventeen',
    'eighteen',
    'nineteen',
  ];
  const tens = [
    '',
    '',
    'twenty',
    'thirty',
    'forty',
    'fifty',
    'sixty',
    'seventy',
    'eighty',
    'ninety',
  ];
  return text
    .replace(/\b\d+(?:[.,]\d+)*\b/gu, value => {
      // Ambiguous years/decimals are left for the unavailable fallback, never guessed.
      if (!/^\d{1,2}$/u.test(value)) return value;
      const n = Number(value);
      return n < 20
        ? ones[n]
        : `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
    })
    .replace(/[-‐‑–—]/gu, ' ');
}
export type AlignReferenceAudio = (
  asset: SampleAudioAsset,
  sentences: readonly AlignmentSentence[],
) => Promise<readonly AlignedWord[] | null>;

/** Matches the native English tokenizer; unsupported/OOV text falls back to paragraph playback. */
export function alignmentWords(text: string): string[] {
  return (
    normalizeAlignmentText(text)
      .toLowerCase()
      .replace(/’/gu, "'")
      .match(/[a-z0-9]+(?:'[a-z0-9]+)*/gu) ?? []
  );
}

/** Structural validation is not an acoustic confidence score or proof that TTS read every word. */
export function mapSentenceCues(
  sentences: readonly AlignmentSentence[],
  words: readonly AlignedWord[],
  durationMs: number,
): SentenceCue[] | null {
  const expected = sentences.flatMap(sentence => alignmentWords(sentence.text));
  if (
    !sentences.length ||
    sentences.length > 32 ||
    !expected.length ||
    words.length !== expected.length ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0
  )
    return null;
  let previousEnd = 0;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (
      word.text !== expected[i] ||
      !Number.isFinite(word.startMs) ||
      !Number.isFinite(word.endMs) ||
      word.startMs < previousEnd ||
      word.endMs <= word.startMs ||
      word.endMs > durationMs + 30
    )
      return null;
    previousEnd = word.endMs;
  }
  const result: SentenceCue[] = [];
  let offset = 0;
  for (const sentence of sentences) {
    const count = alignmentWords(sentence.text).length;
    if (!count) return null;
    result.push({
      segmentId: sentence.id,
      startMs: words[offset].startMs,
      endMs: words[offset + count - 1].endMs,
    });
    offset += count;
  }
  return result;
}

/**
 * One playback job owns its alignment. Queue callers explicitly resolve sentence ranges
 * before playback; the non-queue projection aligns only the active paragraph. Cache reads
 * alone never trigger inference. Old results cannot mutate a subsequent Reader session.
 */
export function createSentenceAlignment({
  segments,
  align,
  signal,
  isBackground,
  onReady,
}: {
  segments: readonly AlignmentSentence[];
  align: AlignReferenceAudio;
  signal: AbortSignal;
  isBackground: () => boolean;
  onReady: () => void;
}) {
  const assets = new Map<SampleAudioSource, SampleAudioAsset>();
  const cues = new Map<SampleAudioSource, readonly SentenceCue[]>();
  const attempted = new Set<SampleAudioSource>();
  return {
    /** Resolve real sentence ranges before constructing native queue items. */
    async clips(source: SampleAudioSource, asset: SampleAudioAsset) {
      if (
        signal.aborted ||
        isBackground() ||
        !source.article ||
        source.article.partIndex !== undefined
      )
        return null;
      const first = segments.findIndex(
        segment => segment.id === source.segmentId,
      );
      const last = segments.findIndex(
        segment => segment.id === source.article!.lastSegmentId,
      );
      const sentences =
        first >= 0 && last >= first ? segments.slice(first, last + 1) : [];
      if (
        sentences.length < 2 ||
        sentences.map(s => s.text).join('\n') !== source.text
      )
        return null;
      try {
        const words = await align(asset, sentences);
        if (signal.aborted || !words) return null;
        const mapped = mapSentenceCues(sentences, words, asset.durationMs);
        if (!mapped) return null;
        cues.set(source, mapped);
        attempted.add(source);
        const cuts = [
          0,
          ...mapped
            .slice(0, -1)
            .map((cue, index) =>
              Math.round((cue.endMs + mapped[index + 1].startMs) / 2),
            ),
          asset.durationMs,
        ];
        return sentences.map((sentence, index) => ({
          source: {
            materialId: source.materialId,
            contentVersion: source.contentVersion,
            segmentId: sentence.id,
            text: sentence.text,
          },
          startMs: cuts[index],
          endMs: cuts[index + 1],
        }));
      } catch {
        return null;
      }
    },
    remember(source: SampleAudioSource, asset: SampleAudioAsset | null) {
      if (asset && !signal.aborted) assets.set(source, asset);
    },
    project(progress: MaterialAudioProgress): MaterialAudioProgress {
      const source = progress.source;
      const asset = assets.get(source);
      if (
        !signal.aborted &&
        !isBackground() &&
        !progress.preparing &&
        asset &&
        source.article &&
        source.article.partIndex === undefined &&
        source.article.lastSegmentId !== source.segmentId &&
        !attempted.has(source)
      ) {
        attempted.add(source);
        const first = segments.findIndex(
          segment => segment.id === source.segmentId,
        );
        const last = segments.findIndex(
          segment => segment.id === source.article!.lastSegmentId,
        );
        const sentences =
          first >= 0 && last >= first ? segments.slice(first, last + 1) : [];
        if (
          sentences.length > 1 &&
          sentences.length <= 32 &&
          sentences.map(sentence => sentence.text).join('\n') === source.text &&
          source.text.length <= 480
        ) {
          align(asset, sentences)
            .then(words => {
              if (signal.aborted || !words) return;
              const mapped = mapSentenceCues(
                sentences,
                words,
                asset.durationMs,
              );
              if (mapped) {
                cues.set(source, mapped);
                onReady();
              }
            })
            .catch(() => {}); // Optional analysis must never stop cached audio playback.
        }
      }
      const timeline = cues.get(source);
      if (
        !timeline ||
        progress.preparing ||
        !Number.isFinite(progress.positionMs)
      )
        return progress;
      let current = timeline[0].segmentId;
      for (const cue of timeline) {
        if (cue.startMs > progress.positionMs!) break;
        current = cue.segmentId;
      }
      return { ...progress, playbackSegmentId: current };
    },
  };
}
