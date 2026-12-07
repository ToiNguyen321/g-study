import type { ModelPackStorage, PinnedModelPack } from './model-pack';

type OwnerFiles = {
  freeBytes(): Promise<number>;
  createStage(packId: string): Promise<string>;
  listNames(): Promise<readonly string[]>;
  removeDirectory(name: string): Promise<void>;
  readActive(packId: string): Promise<string | null>;
  writeMetadata(stage: string, metadata: string): Promise<void>;
  /** Rename within the private model volume. The destination must not exist. */
  renameDirectory(from: string, to: string): Promise<void>;
  /** Atomically replace the owner's active generation record inside the private model volume. */
  replaceActive(packId: string, generation: string): Promise<void>;
  measure: ModelPackStorage['measure'];
};

type PackRuntime = {
  download: ModelPackStorage['download'];
  smokeTest: ModelPackStorage['smokeTest'];
  inUse(generation: string): boolean;
};

const identifier = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const generationId = /^[a-f0-9]{32}$/;

function namesFor(pack: PinnedModelPack) {
  if (!identifier.test(pack.id))
    throw new Error('Invalid model pack identifier.');
  return {
    staging: `stage_${pack.id}_`,
    installed: `model_${pack.id}_`,
  };
}

function namedGeneration(name: string, prefix: string) {
  return (
    name.startsWith(prefix) && generationId.test(name.slice(prefix.length))
  );
}

/** Metadata mirrors the approved descriptor without storing remote URLs or absolute paths. */
export function modelPackMetadata(pack: PinnedModelPack) {
  return JSON.stringify({
    id: pack.id,
    version: pack.version,
    revision: pack.revision,
    engine: pack.engine,
    files: pack.files.map(({ name, bytes, sha256, format }) => ({
      name,
      bytes,
      sha256,
      format,
    })),
  });
}

/**
 * Coordinates durable owner files without routing paths through the UI. A crash before
 * the pointer update leaves the old generation readable and an orphan for recovery.
 */
export function createModelPackStorage(
  files: OwnerFiles,
  runtime: PackRuntime,
): ModelPackStorage {
  return {
    freeBytes: files.freeBytes,
    download: runtime.download,
    measure: files.measure,
    smokeTest: runtime.smokeTest,
    async recover(pack) {
      const names = namesFor(pack);
      const active = await files.readActive(pack.id);
      if (active !== null && !namedGeneration(active, names.installed)) {
        // Corrupt registry data must not delete a possibly valid generation.
        throw new Error('Invalid active model generation.');
      }
      const entries = await files.listNames();
      if (active !== null && !entries.includes(active)) {
        throw new Error('Active model generation is missing.');
      }
      for (const entry of entries) {
        if (entry === active || runtime.inUse(entry)) continue;
        if (
          namedGeneration(entry, names.staging) ||
          namedGeneration(entry, names.installed)
        ) {
          await files.removeDirectory(entry);
        }
      }
    },
    async stage(pack) {
      const names = namesFor(pack);
      const name = await files.createStage(pack.id);
      if (!namedGeneration(name, names.staging))
        throw new Error('Invalid staging generation.');
      return name;
    },
    async activate(pack, stage) {
      const names = namesFor(pack);
      if (!namedGeneration(stage, names.staging))
        throw new Error('Invalid model stage.');
      const installed = names.installed + stage.slice(names.staging.length);
      await files.writeMetadata(stage, modelPackMetadata(pack));
      await files.renameDirectory(stage, installed);
      // Leave an orphan if commit fails. Deleting on ambiguous I/O could remove a live generation.
      await files.replaceActive(pack.id, installed);
    },
    discardStage: files.removeDirectory,
  };
}
