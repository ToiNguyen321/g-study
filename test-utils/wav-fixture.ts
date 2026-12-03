/** Builds a one-second PCM WAV fixture without a network or device dependency. */
export function wavFixture() {
  const bytes = new Uint8Array(48_044);
  const view = new DataView(bytes.buffer);
  const tag = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++)
      bytes[offset + i] = value.charCodeAt(i);
  };
  tag(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  tag(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24_000, true);
  view.setUint32(28, 48_000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, bytes.length - 44, true);
  return bytes;
}
import { encodeWavPcm } from '@/domain/use-cases/audio/wav';

/** Builds a WAV with controlled voiced sections and long quiet gaps. */
export function wavWithPauses(sectionCount: number, gapMs = 800) {
  const voiced = 12_000;
  const gap = gapMs * 24;
  const pcm = new Uint8Array(
    (sectionCount * voiced + (sectionCount - 1) * gap) * 2,
  );
  const view = new DataView(pcm.buffer);
  for (let section = 0; section < sectionCount; section++) {
    const offset = section * (voiced + gap);
    for (let frame = 0; frame < voiced; frame++) {
      view.setInt16((offset + frame) * 2, frame % 2 === 0 ? 1200 : -1200, true);
    }
  }
  return encodeWavPcm(pcm);
}
