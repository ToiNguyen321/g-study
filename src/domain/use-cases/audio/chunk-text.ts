const maxSpeechChunkLength = 1200;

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
