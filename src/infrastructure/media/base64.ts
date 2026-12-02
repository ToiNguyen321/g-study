const alphabet =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function encodeAudioBase64(bytes: Uint8Array) {
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 12_288) {
    let part = '';
    for (let i = offset; i < Math.min(offset + 12_288, bytes.length); i += 3) {
      const a = bytes[i];
      const b = bytes[i + 1] ?? 0;
      const c = bytes[i + 2] ?? 0;
      part +=
        alphabet[Math.floor(a / 4)] +
        alphabet[(a % 4) * 16 + Math.floor(b / 16)] +
        (i + 1 < bytes.length
          ? alphabet[(b % 16) * 4 + Math.floor(c / 64)]
          : '=') +
        (i + 2 < bytes.length ? alphabet[c % 64] : '=');
    }
    parts.push(part);
  }
  return parts.join('');
}

export function decodeAudioBase64(
  value: string,
  maximum: number,
): Uint8Array | null {
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const size = (value.length / 4) * 3 - padding;
  if (!Number.isInteger(size) || size <= 0 || size > maximum) return null;
  const output = new Uint8Array(size);
  let offset = 0;
  for (let i = 0; i < value.length; i += 4) {
    const last = i + 4 === value.length;
    const a = alphabet.indexOf(value[i]);
    const b = alphabet.indexOf(value[i + 1]);
    const c = last && padding === 2 ? 0 : alphabet.indexOf(value[i + 2]);
    const d = last && padding > 0 ? 0 : alphabet.indexOf(value[i + 3]);
    if (a < 0 || b < 0 || c < 0 || d < 0) return null;
    output[offset++] = a * 4 + Math.floor(b / 16);
    if (offset < size) output[offset++] = (b % 16) * 16 + Math.floor(c / 4);
    if (offset < size) output[offset++] = (c % 4) * 64 + d;
  }
  return output;
}
