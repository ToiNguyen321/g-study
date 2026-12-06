import { isSupportedDictionaryDescriptor } from '@/domain/use-cases/dictionary/install';
import type { DictionaryDescriptor } from '@/domain/use-cases/dictionary/install';

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** Converts bundled build metadata to the existing installer contract. Disabled or incomplete
 * metadata never enables network IO; complete disabled metadata stays visible in Settings. Previous pinned versions remain a separate trust-list entry.
 */
export function parseDictionaryReleaseDescriptor(
  value: unknown,
): DictionaryDescriptor | null {
  const row = record(value);
  const source = record(row?.source);
  const download = record(row?.download);
  const installed = record(row?.installed);
  if (
    !row ||
    typeof row.enabled !== 'boolean' ||
    !source ||
    !download ||
    !installed ||
    row.schemaVersion !== 1 ||
    row.targetLanguage !== 'en' ||
    row.explanationLanguage !== 'vi' ||
    typeof row.version !== 'number' ||
    !Number.isSafeInteger(row.version) ||
    row.version < 1 ||
    row.packId !== 'dictionary-full' ||
    typeof source.repository !== 'string' ||
    source.repository !==
      'https://github.com/skypediacode/english-vietnamese-dictionary' ||
    typeof source.commit !== 'string' ||
    !/^[a-f0-9]{40}$/.test(source.commit) ||
    typeof source.sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(source.sha256) ||
    typeof source.license !== 'string' ||
    typeof source.attributionUrl !== 'string' ||
    download.compression !== 'gzip' ||
    typeof download.url !== 'string' ||
    typeof download.sha256 !== 'string' ||
    typeof download.bytes !== 'number' ||
    typeof installed.sha256 !== 'string' ||
    typeof installed.bytes !== 'number' ||
    typeof installed.entryCount !== 'number'
  )
    return null;
  try {
    const releaseURL = new URL(download.url);
    if (
      !releaseURL.pathname.endsWith(
        `/releases/download/dictionary-full-v${row.version}/dictionary-full-v${row.version}.sqlite.gz`,
      )
    )
      return null;
    const attribution = new URL(source.attributionUrl);
    if (
      attribution.protocol !== 'https:' ||
      attribution.username ||
      attribution.password ||
      attribution.hash ||
      (attribution.port && attribution.port !== '443')
    )
      return null;
  } catch {
    return null;
  }
  const descriptor: DictionaryDescriptor = {
    id: row.packId,
    version: String(row.version),
    schemaVersion: 1,
    targetLanguage: 'en',
    explanationLanguage: 'vi',
    enabled: row.enabled,
    url: download.url,
    compression: 'gzip',
    downloadSha256: download.sha256,
    downloadBytes: download.bytes,
    sha256: installed.sha256,
    installedBytes: installed.bytes,
    entryCount: installed.entryCount,
    source: 'Skypedia · English–Vietnamese',
    sourceVersion: source.commit,
    license: source.license,
    attribution: `${source.repository} · ${source.attributionUrl}`,
  };
  return isSupportedDictionaryDescriptor(descriptor) ? descriptor : null;
}
