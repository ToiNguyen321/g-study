import type { SampleAudioSource } from '@/domain/entities/audio/sample-audio';
import type { ReaderDocument } from '@/domain/entities/reader/reader';

// Reserve headroom under the 3 MiB WAV cap for narration with pauses or a slow voice.
export const maxSpeechChunkLength = 480;
export const speechSentenceSeparator = '\n';

/** Splits long speech text without dropping or reordering source characters. */
export function chunkSpeechText(text: string): string[] {
  if (text.length <= maxSpeechChunkLength) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > maxSpeechChunkLength) {
    const limit = maxSpeechChunkLength;
    const minimumBoundary = Math.floor(limit * 0.6);
    let boundary = -1;

    for (let index = limit; index >= minimumBoundary; index--) {
      if (
        /[.!?;:\n]/u.test(remaining[index - 1]) &&
        /\s/u.test(remaining[index] ?? ' ')
      ) {
        boundary = index;
        break;
      }
    }
    if (boundary < 0) {
      for (let index = limit; index >= minimumBoundary; index--) {
        if (/\s/u.test(remaining[index - 1])) {
          boundary = index;
          break;
        }
      }
    }
    if (boundary < 0) boundary = limit;

    if (
      boundary < remaining.length &&
      remaining.charCodeAt(boundary - 1) >= 0xd800 &&
      remaining.charCodeAt(boundary - 1) <= 0xdbff &&
      remaining.charCodeAt(boundary) >= 0xdc00 &&
      remaining.charCodeAt(boundary) <= 0xdfff
    ) {
      boundary--;
    }

    chunks.push(remaining.slice(0, boundary));
    remaining = remaining.slice(boundary);
  }

  if (remaining.length > 0) chunks.push(remaining);
  return chunks;
}

type ArticleSpeechChunk = {
  source: SampleAudioSource;
  sentences: readonly SampleAudioSource[];
};

function groupSentences(
  sentences: readonly SampleAudioSource[],
): ArticleSpeechChunk {
  const first = sentences[0];
  const last = sentences[sentences.length - 1];
  return {
    source:
      sentences.length === 1
        ? first
        : {
            ...first,
            text: sentences
              .map(sentence => sentence.text)
              .join(speechSentenceSeparator),
            article: { lastSegmentId: last.segmentId },
          },
    sentences,
  };
}

/** Packs adjacent Reader segments into stable Gemini requests, retaining sentence cache addresses. */
export function planArticleSpeech(
  document: Pick<ReaderDocument, 'id' | 'contentVersion' | 'segments'>,
): ArticleSpeechChunk[] {
  const scope = {
    materialId: document.id,
    contentVersion: document.contentVersion,
  };
  const chunks: ArticleSpeechChunk[] = [];
  let sentences: SampleAudioSource[] = [];
  let text = '';

  function flush() {
    if (!sentences.length) return;
    chunks.push(groupSentences(sentences));
    sentences = [];
    text = '';
  }

  for (const segment of document.segments) {
    const source = { ...scope, segmentId: segment.id, text: segment.text };
    if (segment.text.length > maxSpeechChunkLength) {
      flush();
      chunkSpeechText(segment.text).forEach((part, partIndex) =>
        chunks.push({
          source: {
            ...source,
            text: part,
            article: { lastSegmentId: segment.id, partIndex },
          },
          sentences: [],
        }),
      );
      continue;
    }
    if (
      text &&
      text.length + speechSentenceSeparator.length + segment.text.length >
        maxSpeechChunkLength
    )
      flush();
    text = text ? text + speechSentenceSeparator + segment.text : segment.text;
    sentences.push(source);
  }
  flush();
  return chunks;
}

/** Starts a Gemini plan on an exact sentence while preserving later group cache keys. */
export function planArticleSpeechFrom(
  document: Parameters<typeof planArticleSpeech>[0],
  segmentId?: string,
): ArticleSpeechChunk[] {
  const chunks = planArticleSpeech(document);
  if (!segmentId) return chunks;
  const index = chunks.findIndex(
    ({ source, sentences }) =>
      source.segmentId === segmentId ||
      sentences.some(sentence => sentence.segmentId === segmentId),
  );
  if (index < 0) return [];
  const remaining = chunks.slice(index);
  const first = remaining[0];
  if (first.source.segmentId !== segmentId) {
    const offset = first.sentences.findIndex(
      sentence => sentence.segmentId === segmentId,
    );
    remaining[0] = groupSentences(first.sentences.slice(offset));
  }
  return remaining;
}
