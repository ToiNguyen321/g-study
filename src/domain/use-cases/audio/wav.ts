import { sampleAudioMaxBytes } from '@/domain/entities/audio/sample-audio';

/** Finds the audio payload of a bounded 24 kHz mono PCM WAV, including files with extra RIFF chunks. */
export function readWavPcm(bytes: Uint8Array) {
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
  let dataStart = 0;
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
      dataStart = body;
    }
    offset = next;
  }
  if (offset !== bytes.length || dataLength === 0) return null;
  return bytes.subarray(dataStart, dataStart + dataLength);
}

/** Validates unary Gemini LPCM output before giving bytes to a native decoder. */
export function wavDuration(bytes: Uint8Array) {
  const pcm = readWavPcm(bytes);
  return pcm ? Math.max(1, Math.round(pcm.length / 48)) : null;
}

/** Wraps frame-aligned 24 kHz mono PCM in a standalone WAV file. */
export function encodeWavPcm(pcm: Uint8Array) {
  const bytes = new Uint8Array(44 + pcm.length);
  const view = new DataView(bytes.buffer);
  const fourCC = (offset: number, id: string) => {
    for (let index = 0; index < 4; index++)
      bytes[offset + index] = id.charCodeAt(index);
  };
  fourCC(0, 'RIFF');
  fourCC(8, 'WAVE');
  fourCC(12, 'fmt ');
  fourCC(36, 'data');
  view.setUint32(4, bytes.length - 8, true);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24_000, true);
  view.setUint32(28, 48_000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, pcm.length, true);
  bytes.set(pcm, 44);
  return bytes;
}
