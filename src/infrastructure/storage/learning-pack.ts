import {
  assetsRoot,
  identity,
  integer,
  object,
  updateLimits,
} from '@/domain/remote-updates/contract';
import type {
  LearningPackSource,
  PackRecord,
} from '@/domain/remote-updates/pack';
import { decodeUtf8Strict } from '@/domain/use-cases/backup/sha256';
import {
  decodeAudioBase64,
  encodeAudioBase64,
} from '@/infrastructure/media/base64';
import { runLearningTransfer } from './learning-download';
import nativeMedia from '@/specs/NativeGStudyMedia';
import { loadLearningFileSystem } from './learning-files';

export const supportsLearningPacks = !!nativeMedia?.downloadLearningPack;
const activeFolders = new Set<string>();
/** Remove only this module's private, inactive cache directories during restart recovery. */
export async function cleanupLearningPackStages() {
  const fs = await loadLearningFileSystem();
  for (const entry of await fs.readDir(fs.CachesDirectoryPath)) {
    if (
      /^gstudy-learning-pack-learning_[a-zA-Z0-9_-]+$/.test(entry.name) &&
      entry.isDirectory() &&
      !activeFolders.has(entry.path)
    )
      await fs.unlink(entry.path);
  }
}

/** Native verifies compressed hash and streams bounded gzip output; JS reads one canonical envelope record at a time. */
export const openLearningPack: LearningPackSource = async (
  pack,
  signal,
  progress,
) => {
  const fs = await loadLearningFileSystem();
  let folder = '';
  let path: string;
  try {
    path = await runLearningTransfer(
      signal,
      pack.byteLength,
      180000,
      progress,
      async (id, media) => {
        folder = `${fs.CachesDirectoryPath.replace(
          /\/$/,
          '',
        )}/gstudy-learning-pack-${id}`;
        activeFolders.add(folder);
        const file = await media.downloadLearningPack(
          id,
          assetsRoot + pack.path,
          pack.byteLength,
          pack.sha256,
          pack.uncompressedByteLength,
        );
        if (file !== `${folder}/envelope.json`) throw new Error('invalidStage');
        return file;
      },
    );
  } catch (error) {
    if (folder && (await fs.exists(folder))) await fs.unlink(folder);
    activeFolders.delete(folder);
    throw error;
  }
  progress(pack.byteLength);
  async function* lines() {
    let buffer = '';
    for (
      let offset = 0;
      offset < pack.uncompressedByteLength;
      offset += 16384
    ) {
      if (signal.aborted) throw new Error('canceled');
      buffer += await fs.read(
        path,
        Math.min(16384, pack.uncompressedByteLength - offset),
        offset,
        'utf8',
      );
      let end = buffer.indexOf('\n');
      while (end >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        yield line;
        end = buffer.indexOf('\n');
      }
      if (buffer.length > Math.ceil(updateLimits.item / 3) * 4 + 1024)
        throw new Error('tooLarge');
    }
    if (buffer) throw new Error('invalidEnvelope');
  }
  async function* records(): AsyncIterable<PackRecord> {
    let header = false,
      footer = false,
      count = 0,
      comma = true;
    for await (const line of lines()) {
      if (!header) {
        if (line !== '{"schemaVersion":1,"items":[')
          throw new Error('incompatible');
        header = true;
        continue;
      }
      if (footer) throw new Error('invalidEnvelope');
      if (line === ']}') {
        if (!count || comma) throw new Error('invalidEnvelope');
        footer = true;
        continue;
      }
      if (count && !comma) throw new Error('invalidEnvelope');
      comma = line.endsWith(',');
      const value = object(JSON.parse(comma ? line.slice(0, -1) : line));
      if (
        (value.kind !== 'lesson' && value.kind !== 'deck') ||
        typeof value.payloadBase64 !== 'string' ||
        value.payloadBase64.length > Math.ceil(updateLimits.item / 3) * 4
      )
        throw new Error('invalidEnvelope');
      const bytes = decodeAudioBase64(value.payloadBase64, updateLimits.item);
      if (!bytes || encodeAudioBase64(bytes) !== value.payloadBase64)
        throw new Error('invalidBase64');
      const raw = decodeUtf8Strict(bytes);
      if (raw === null) throw new Error('invalidUtf8');
      count++;
      if (count > pack.itemCount) throw new Error('countMismatch');
      yield {
        kind: value.kind,
        id: identity(value.id),
        version: integer(value.version),
        raw,
      };
    }
    if (!footer || count !== pack.itemCount) throw new Error('countMismatch');
  }
  return {
    records: records(),
    async close() {
      try {
        if (folder && (await fs.exists(folder))) await fs.unlink(folder);
      } finally {
        activeFolders.delete(folder);
      }
    },
  };
};
