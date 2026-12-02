import {
  backupFailure,
  maxBackupArchiveBytes,
  maxBackupEntries,
} from '@/domain/entities/backup/backup';
import type { BackupResult } from '@/domain/entities/backup/backup';
import { decodeUtf8Strict, encodeUtf8 } from './sha256';

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let bit = 0; bit < 8; bit++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[i] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export type ZipEntry = { path: string; bytes: Uint8Array };

/** Validates an archive path against traversal, absolute paths, and unsafe characters. */
export function isSafeArchivePath(path: string): boolean {
  if (!path || path.length > 512) return false;
  if (
    path.startsWith('/') ||
    path.startsWith('\\') ||
    /^[A-Za-z]:/.test(path)
  ) {
    return false;
  }
  if (path.includes('\\') || path.includes('\0')) return false;
  const parts = path.split('/');
  return parts.every(part => part.length > 0 && part !== '.' && part !== '..');
}

/** Builds an uncompressed deterministic ZIP archive (STORE method 0) with UTF-8 paths. */
export function buildZipArchive(entries: ZipEntry[]): Uint8Array {
  const localRecords: {
    nameBytes: Uint8Array;
    bytes: Uint8Array;
    crc: number;
    offset: number;
  }[] = [];
  let totalSize = 0;

  for (const entry of entries) {
    if (!isSafeArchivePath(entry.path)) {
      throw new Error(`Unsafe archive path: ${entry.path}`);
    }
    const nameBytes = encodeUtf8(entry.path);
    localRecords.push({
      nameBytes,
      bytes: entry.bytes,
      crc: crc32(entry.bytes),
      offset: totalSize,
    });
    totalSize += 30 + nameBytes.length + entry.bytes.length;
  }

  const centralOffset = totalSize;
  for (const record of localRecords) {
    totalSize += 46 + record.nameBytes.length;
  }
  totalSize += 22;

  const output = new Uint8Array(totalSize);
  const view = new DataView(output.buffer);
  let cursor = 0;

  for (const record of localRecords) {
    view.setUint32(cursor, 0x04034b50, true);
    view.setUint16(cursor + 4, 20, true);
    view.setUint16(cursor + 6, 0x0800, true);
    view.setUint16(cursor + 8, 0, true);
    view.setUint16(cursor + 10, 0, true);
    view.setUint16(cursor + 12, 0, true);
    view.setUint32(cursor + 14, record.crc, true);
    view.setUint32(cursor + 18, record.bytes.length, true);
    view.setUint32(cursor + 22, record.bytes.length, true);
    view.setUint16(cursor + 26, record.nameBytes.length, true);
    view.setUint16(cursor + 28, 0, true);
    cursor += 30;
    output.set(record.nameBytes, cursor);
    cursor += record.nameBytes.length;
    output.set(record.bytes, cursor);
    cursor += record.bytes.length;
  }

  for (const record of localRecords) {
    view.setUint32(cursor, 0x02014b50, true);
    view.setUint16(cursor + 4, 20, true);
    view.setUint16(cursor + 6, 20, true);
    view.setUint16(cursor + 8, 0x0800, true);
    view.setUint16(cursor + 10, 0, true);
    view.setUint16(cursor + 12, 0, true);
    view.setUint16(cursor + 14, 0, true);
    view.setUint32(cursor + 16, record.crc, true);
    view.setUint32(cursor + 20, record.bytes.length, true);
    view.setUint32(cursor + 24, record.bytes.length, true);
    view.setUint16(cursor + 28, record.nameBytes.length, true);
    view.setUint16(cursor + 30, 0, true);
    view.setUint16(cursor + 32, 0, true);
    view.setUint16(cursor + 34, 0, true);
    view.setUint16(cursor + 36, 0, true);
    view.setUint32(cursor + 38, 0, true);
    view.setUint32(cursor + 42, record.offset, true);
    cursor += 46;
    output.set(record.nameBytes, cursor);
    cursor += record.nameBytes.length;
  }

  view.setUint32(cursor, 0x06054b50, true);
  view.setUint16(cursor + 4, 0, true);
  view.setUint16(cursor + 6, 0, true);
  view.setUint16(cursor + 8, localRecords.length, true);
  view.setUint16(cursor + 10, localRecords.length, true);
  view.setUint32(cursor + 12, cursor - centralOffset, true);
  view.setUint32(cursor + 16, centralOffset, true);
  view.setUint16(cursor + 20, 0, true);

  return output;
}

/** Parses and validates a STORE ZIP archive, rejecting traversal, duplicates, and corruption. */
export function parseZipArchive(bytes: Uint8Array): BackupResult<ZipEntry[]> {
  if (bytes.length < 22 || bytes.length > maxBackupArchiveBytes) {
    return backupFailure('invalidArchive');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65_557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      const commentLen = view.getUint16(i + 20, true);
      if (i + 22 + commentLen === bytes.length) {
        eocdOffset = i;
        break;
      }
    }
  }
  if (eocdOffset < 0) return backupFailure('invalidArchive');

  const diskNumber = view.getUint16(eocdOffset + 4, true);
  const cdDisk = view.getUint16(eocdOffset + 6, true);
  const diskEntries = view.getUint16(eocdOffset + 8, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  if (
    diskNumber !== 0 ||
    cdDisk !== 0 ||
    diskEntries !== totalEntries ||
    totalEntries > maxBackupEntries ||
    cdOffset + cdSize > eocdOffset
  ) {
    return backupFailure('invalidArchive');
  }

  const seen = new Set<string>();
  const entries: ZipEntry[] = [];
  let cursor = cdOffset;

  for (let index = 0; index < totalEntries; index++) {
    if (cursor + 46 > cdOffset + cdSize) {
      return backupFailure('invalidArchive');
    }
    if (view.getUint32(cursor, true) !== 0x02014b50) {
      return backupFailure('invalidArchive');
    }
    const method = view.getUint16(cursor + 10, true);
    const expectedCrc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);

    if (
      method !== 0 ||
      compressedSize !== uncompressedSize ||
      compressedSize > maxBackupArchiveBytes ||
      cursor + 46 + nameLen + extraLen + commentLen > cdOffset + cdSize
    ) {
      return backupFailure('invalidArchive');
    }

    const name = decodeUtf8Strict(
      bytes.subarray(cursor + 46, cursor + 46 + nameLen),
    );
    if (name === null || !isSafeArchivePath(name)) {
      return backupFailure('unsafePath');
    }
    if (seen.has(name)) {
      return backupFailure('unsafePath');
    }
    seen.add(name);
    cursor += 46 + nameLen + extraLen + commentLen;

    if (localOffset + 30 > cdOffset) {
      return backupFailure('invalidArchive');
    }
    if (view.getUint32(localOffset, true) !== 0x04034b50) {
      return backupFailure('invalidArchive');
    }
    const localMethod = view.getUint16(localOffset + 8, true);
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + uncompressedSize;
    if (localMethod !== 0 || dataEnd > cdOffset) {
      return backupFailure('invalidArchive');
    }
    const payload = bytes.slice(dataStart, dataEnd);
    if (crc32(payload) !== expectedCrc) {
      return backupFailure('checksumMismatch');
    }
    entries.push({ path: name, bytes: payload });
  }

  return { kind: 'right', value: entries };
}
