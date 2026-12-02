import { sampleAudioMaxBytes } from '@/domain/entities/audio/sample-audio';

/** Validates unary Gemini LPCM output before giving bytes to a native decoder. */
export function wavDuration(bytes: Uint8Array) {
  if (bytes.length < 44 || bytes.length > sampleAudioMaxBytes) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fourCC = (offset: number) =>
    String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (
    fourCC(0) !== 'RIFF' ||
    fourCC(8) !== 'WAVE' ||
    view.getUint32(4, true) + 8 !== bytes.length
  )
    return null;
  let hasFormat = false;
  let dataLength = 0;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = fourCC(offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    const next = body + size + (size % 2);
    if (next > bytes.length) return null;
    if (id === 'fmt ') {
      if (
        hasFormat ||
        size < 16 ||
        view.getUint16(body, true) !== 1 ||
        view.getUint16(body + 2, true) !== 1 ||
        view.getUint32(body + 4, true) !== 24_000 ||
        view.getUint32(body + 8, true) !== 48_000 ||
        view.getUint16(body + 12, true) !== 2 ||
        view.getUint16(body + 14, true) !== 16
      )
        return null;
      hasFormat = true;
    } else if (id === 'data') {
      if (!hasFormat || dataLength !== 0 || size === 0 || size % 2 !== 0)
        return null;
      dataLength = size;
    }
    offset = next;
  }
  if (offset !== bytes.length || dataLength === 0) return null;
  return Math.max(1, Math.round(dataLength / 48));
}
