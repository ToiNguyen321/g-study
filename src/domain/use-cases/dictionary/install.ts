/** Trusted metadata pins both downloaded bytes and the installed SQLite contents. */
export type DictionaryDescriptor = {
  id: string;
  version: string;
  schemaVersion: 1;
  targetLanguage: 'en';
  explanationLanguage: 'vi';
  url: string;
  sha256: string;
  /** Legacy QA fixtures may be raw SQLite; release packs use gzip. */
  compression?: 'gzip';
  downloadSha256?: string;
  enabled?: boolean;
  downloadBytes: number;
  installedBytes: number;
  entryCount: number;
  source: string;
  sourceVersion: string;
  license: string;
  attribution: string;
};

/** Common immutable metadata for bundled Basic and installed Full. */
export type DictionaryPackInfo = Omit<
  DictionaryDescriptor,
  'url' | 'downloadBytes' | 'compression' | 'downloadSha256' | 'enabled'
>;

export type DictionaryInstallPhase = 'downloading' | 'verifying' | 'installing';

/** Reject unsupported descriptors before file or network operations. */
export function isSupportedDictionaryDescriptor(
  value: DictionaryDescriptor,
): boolean {
  try {
    const url = new URL(value.url);
    return (
      /^[a-zA-Z0-9_-]{1,80}$/.test(value.id) &&
      !!value.version.trim() &&
      value.version.length <= 120 &&
      value.schemaVersion === 1 &&
      value.targetLanguage === 'en' &&
      value.explanationLanguage === 'vi' &&
      url.protocol === 'https:' &&
      !!url.hostname &&
      !url.username &&
      !url.password &&
      !url.hash &&
      (!url.port || url.port === '443') &&
      (value.compression === undefined ||
        (value.compression === 'gzip' &&
          url.hostname === 'github.com' &&
          !url.search &&
          /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/releases\/download\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\.sqlite\.gz$/.test(
            url.pathname,
          ) &&
          typeof value.downloadSha256 === 'string' &&
          /^[a-f0-9]{64}$/.test(value.downloadSha256))) &&
      /^[a-f0-9]{64}$/.test(value.sha256) &&
      Number.isSafeInteger(value.downloadBytes) &&
      value.downloadBytes > 0 &&
      value.downloadBytes <= 20 * 1024 * 1024 &&
      Number.isSafeInteger(value.installedBytes) &&
      value.installedBytes > 0 &&
      value.installedBytes <= 50 * 1024 * 1024 &&
      (value.compression === 'gzip' ||
        value.installedBytes === value.downloadBytes) &&
      Number.isSafeInteger(value.entryCount) &&
      value.entryCount > 0 &&
      [
        value.source,
        value.sourceVersion,
        value.license,
        value.attribution,
      ].every(text => text.trim().length > 0 && text.length <= 4000) &&
      [
        value.source,
        value.sourceVersion,
        value.version,
        value.license,
        value.attribution,
      ].join(' · ').length <= 4000
    );
  } catch {
    return false;
  }
}

export interface DictionaryInstallerPort {
  /** Enforce pinned GitHub HTTPS/redirect policy, stream to staging and cap actual bytes. */
  download(
    descriptor: DictionaryDescriptor,
    onProgress: (bytes: number) => void,
    signal: AbortSignal,
  ): Promise<string>;
  /** Extract gzip into separate managed staging, enforcing CRC/end-of-stream and output byte cap. */
  extract?(
    path: string,
    maxBytes: number,
    signal: AbortSignal,
  ): Promise<string>;
  freeBytes(): Promise<number>;
  size(path: string): Promise<number>;
  hash(path: string): Promise<string>;
  /** Open read-only and validate integrity, schema, indexes, language pair and counts. */
  verify(path: string, descriptor: DictionaryDescriptor): Promise<boolean>;
  /** Commit the verified file's registry pointer atomically, preserving the previous pack on failure. */
  promote(path: string, descriptor: DictionaryDescriptor): Promise<void>;
  discard(path: string): Promise<void>;
}

/** One job at a time. Cancellation stops before promotion; once promotion starts its commit wins. */
export function createDictionaryInstaller(
  port: DictionaryInstallerPort,
  descriptors: readonly DictionaryDescriptor[],
) {
  let running = false;
  return {
    async install(
      id: string,
      onProgress: (bytes: number) => void,
      signal: AbortSignal,
      onPhase?: (phase: DictionaryInstallPhase) => void,
    ) {
      const descriptor = descriptors.find(value => value.id === id);
      if (
        !descriptor ||
        running ||
        descriptor.enabled === false ||
        (descriptor.compression === 'gzip' && !port.extract) ||
        !isSupportedDictionaryDescriptor(descriptor)
      )
        return { kind: 'unavailable' as const };
      running = true;
      let staging: string | undefined;
      let compressed: string | undefined;
      try {
        if (signal.aborted) return { kind: 'canceled' as const };
        const free = await port.freeBytes();
        if (
          !Number.isFinite(free) ||
          free < descriptor.downloadBytes + descriptor.installedBytes
        )
          return { kind: 'noSpace' as const };
        if (signal.aborted) return { kind: 'canceled' as const };
        onPhase?.('downloading');
        staging = await port.download(descriptor, onProgress, signal);
        if (signal.aborted) return { kind: 'canceled' as const };
        onPhase?.('verifying');
        if (descriptor.compression === 'gzip') {
          compressed = staging;
          if (
            (await port.size(compressed)) !== descriptor.downloadBytes ||
            (await port.hash(compressed)) !== descriptor.downloadSha256
          )
            return { kind: 'invalid' as const };
          if (signal.aborted) return { kind: 'canceled' as const };
          try {
            staging = await port.extract!(
              compressed,
              descriptor.installedBytes,
              signal,
            );
          } catch {
            return {
              kind: signal.aborted
                ? ('canceled' as const)
                : ('invalid' as const),
            };
          }
        }
        if (signal.aborted) return { kind: 'canceled' as const };
        if (
          (await port.size(staging)) !== descriptor.installedBytes ||
          (await port.hash(staging)) !== descriptor.sha256 ||
          !(await port.verify(staging, descriptor))
        )
          return { kind: 'invalid' as const };
        if (signal.aborted) return { kind: 'canceled' as const };
        onPhase?.('installing');
        await port.promote(staging, descriptor);
        staging = undefined;
        return { kind: 'ready' as const };
      } catch {
        return {
          kind: signal.aborted ? ('canceled' as const) : ('error' as const),
        };
      } finally {
        if (staging) await port.discard(staging).catch(() => {});
        if (compressed && compressed !== staging)
          await port.discard(compressed).catch(() => {});
        running = false;
      }
    },
  };
}
