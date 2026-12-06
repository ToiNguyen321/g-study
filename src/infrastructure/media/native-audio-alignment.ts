import nativeMedia from '@/specs/NativeGStudyMedia';
import type { AlignReferenceAudio } from '@/domain/use-cases/audio/sentence-alignment';
import { normalizeAlignmentText } from '@/domain/use-cases/audio/sentence-alignment';

/** Old native builds and unavailable models preserve the existing paragraph-level player. */
export const alignReferenceAudio: AlignReferenceAudio = async (
  asset,
  sentences,
) => {
  if (!nativeMedia || typeof nativeMedia.alignReferenceAudio !== 'function')
    return null;
  try {
    const json = await nativeMedia.alignReferenceAudio(
      asset.fileId,
      asset.checksum,
      JSON.stringify(
        sentences.map(sentence => ({
          id: sentence.id,
          text: normalizeAlignmentText(sentence.text),
        })),
      ),
    );
    if (json.length > 64_000) return null;
    const words: unknown = JSON.parse(json);
    if (
      !Array.isArray(words) ||
      words.length > 512 ||
      words.some(
        word =>
          !word ||
          typeof word.text !== 'string' ||
          typeof word.startMs !== 'number' ||
          typeof word.endMs !== 'number',
      )
    )
      return null;
    return words;
  } catch {
    return null;
  }
};
