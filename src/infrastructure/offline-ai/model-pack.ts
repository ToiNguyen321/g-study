import type { DownloadProgress } from '@/domain/services/download-progress';
import { createExclusiveOfflineJob } from './exclusive-job';

export type PinnedModelPack = {
  id: string;
  version: string;
  engine: string;
  language: string;
  revision: string;
  license: string;
  notice: string;
  provenance: string;
  hosts: readonly string[];
  files: readonly {
    name: string;
    url: string;
    bytes: number;
    sha256: string;
    format: string;
  }[];
};

/** The native writer must check every redirect before connecting, cap bytes before writing,
 * use no auth/cookies and use bounded timeouts. Paths remain private to the owner adapter.
 */
export type ModelPackStorage = {
  /** Reconcile only this pack's abandoned stages and unreferenced generations. */
  recover(pack: PinnedModelPack): Promise<void>;
  freeBytes(): Promise<number>;
  stage(pack: PinnedModelPack): Promise<string>;
  download(input: {
    url: string;
    stage: string;
    file: string;
    maxBytes: number;
    redirectHosts: readonly string[];
    wifiOnly: boolean;
    signal: AbortSignal;
    onProgress?: (bytes: number) => void;
  }): Promise<void>;
  measure(
    stage: string,
    file: string,
  ): Promise<{ bytes: number; sha256: string }>;
  smokeTest(
    pack: PinnedModelPack,
    stage: string,
    signal: AbortSignal,
  ): Promise<void>;
  /** Atomically promote a verified generation and commit its registry entry. Keep the old generation on failure. */
  activate(pack: PinnedModelPack, stage: string): Promise<void>;
  /** Remove only the stage owned by this job. Activated generations use a separate path. */
  discardStage(stage: string): Promise<void>;
};

const part = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const digest = /^[a-f0-9]{64}$/;
const gitRevision = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/;

function approvedUrl(value: string, hosts: readonly string[]) {
  // Use a restricted authority syntax consistently on Hermes and Node.
  if (/[^!-~]|[\\#]/.test(value)) return null;
  const match = /^https:\/\/([a-z0-9.-]+)(?::443)?(\/[^?]*)(?:\?.*)?$/.exec(
    value,
  );
  return match && hosts.includes(match[1]) ? match[2] : null;
}

function downloadBytes(pack: PinnedModelPack) {
  if (
    !part.test(pack.id) ||
    !part.test(pack.version) ||
    !gitRevision.test(pack.revision) ||
    !pack.engine ||
    !pack.language ||
    !pack.license ||
    !pack.notice ||
    !pack.provenance ||
    !pack.hosts.length ||
    pack.hosts.length > 16 ||
    !pack.files.length ||
    pack.files.length > 64
  )
    return null;
  let total = 0;
  const filenames = new Set<string>();
  for (const file of pack.files) {
    const pathname = approvedUrl(file.url, pack.hosts);
    if (
      !part.test(file.name) ||
      file.name.toLowerCase() === 'pack-info.json' ||
      !part.test(file.format) ||
      filenames.has(file.name.toLowerCase()) ||
      !Number.isSafeInteger(file.bytes) ||
      file.bytes <= 0 ||
      file.bytes > 2 * 1024 * 1024 * 1024 ||
      !digest.test(file.sha256) ||
      !pathname
    )
      return null;
    // The direct-file layout makes size predictable and avoids archive extraction.
    const segments = pathname.slice(1).split('/');
    if (
      file.url.includes('?') ||
      // GitHub forbids bare SHA tag names. Accept only the exact pinned version+SHA
      // at the release tag position; never arbitrary suffixes or a mutable tag.
      !(
        segments.includes(pack.revision) ||
        (file.url.startsWith('https://github.com/') &&
          segments[2] === 'releases' &&
          segments[3] === 'download' &&
          segments[4] === `${pack.version}-${pack.revision}`)
      ) ||
      segments.some(
        segment =>
          !part.test(segment) || segment === 'latest' || segment === 'main',
      )
    )
      return null;
    filenames.add(file.name.toLowerCase());
    total += file.bytes;
  }
  return Number.isSafeInteger(total) ? total : null;
}

/** Shares one model transfer slot across supported download owners. */
export const offlineModelDownloads = createExclusiveOfflineJob(() => true);

type InstallState = 'downloading' | 'verifying' | 'installing';
type InstallResult =
  | 'ready'
  | 'unsupported'
  | 'noSpace'
  | 'busy'
  | 'canceled'
  | 'invalidPack'
  | 'error';

/** Internal app-managed direct-file installer. Supply a pinned catalog at composition, never from UI or network. */
export function createModelPackInstaller(
  catalog: readonly PinnedModelPack[],
  storage: ModelPackStorage,
  headroomBytes: number,
) {
  return async function install(
    selection: {
      id: string;
      version: string;
      confirmedBytes: number;
      allowCellular?: boolean;
    },
    onState: (state: InstallState) => void,
    signal?: AbortSignal,
    onProgress?: (progress: DownloadProgress) => void,
  ): Promise<InstallResult> {
    const pack = catalog.find(
      entry => entry.id === selection.id && entry.version === selection.version,
    );
    if (!pack) return 'unsupported';
    const total = downloadBytes(pack);
    if (total === null || selection.confirmedBytes !== total)
      return 'invalidPack';
    const peak = total + headroomBytes;
    if (
      !Number.isSafeInteger(peak) ||
      !Number.isSafeInteger(headroomBytes) ||
      headroomBytes < 0
    ) {
      return 'invalidPack';
    }
    let committed = false;
    try {
      const result = await offlineModelDownloads.run<InstallResult>(
        async active => {
          await storage.recover(pack);
          // Staging and live generation share a volume. Existing files already consume free space.
          const free = await storage.freeBytes();
          if (!Number.isSafeInteger(free) || free < 0) return 'error';
          if (free < peak) return 'noSpace';
          if (active.aborted) return 'canceled';
          const stage = await storage.stage(pack);
          try {
            onState('downloading');
            let completed = 0;
            onProgress?.({ completed, total, unit: 'bytes' });
            for (const file of pack.files) {
              if (active.aborted) return 'canceled';
              // A late sample from a finished/failed file cannot alter the next phase.
              let currentFile = true;
              let received = 0;
              try {
                await storage.download({
                  url: file.url,
                  stage,
                  file: file.name,
                  maxBytes: file.bytes,
                  redirectHosts: pack.hosts,
                  wifiOnly: selection.allowCellular !== true,
                  signal: active,
                  onProgress: bytes => {
                    if (
                      currentFile &&
                      !active.aborted &&
                      Number.isSafeInteger(bytes) &&
                      bytes >= received &&
                      bytes <= file.bytes
                    ) {
                      received = bytes;
                      onProgress?.({
                        completed: completed + bytes,
                        total,
                        unit: 'bytes',
                      });
                    }
                  },
                });
              } finally {
                currentFile = false;
              }
              completed += file.bytes;
              if (!active.aborted)
                onProgress?.({ completed, total, unit: 'bytes' });
            }
            if (active.aborted) return 'canceled';
            onState('verifying');
            for (const file of pack.files) {
              if (active.aborted) return 'canceled';
              const actual = await storage.measure(stage, file.name);
              if (actual.bytes !== file.bytes || actual.sha256 !== file.sha256)
                return 'invalidPack';
            }
            if (active.aborted) return 'canceled';
            await storage.smokeTest(pack, stage, active);
            if (active.aborted) return 'canceled';
            onState('installing');
            if (active.aborted) return 'canceled';
            await storage.activate(pack, stage);
            committed = true;
            return 'ready';
          } finally {
            await storage.discardStage(stage);
          }
        },
        signal,
      );
      if (committed) return 'ready';
      return result.kind === 'completed' ? result.value : result.kind;
    } catch {
      return committed ? 'ready' : 'error';
    }
  };
}
