import { isLearningLevel } from '@/domain/learning/content';
import type { LearningLevel } from '@/domain/learning/content';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';

export const assetsRoot =
  'https://raw.githubusercontent.com/ToiNguyen321/g-study-assets/main/';
export const updateLimits = {
  manifest: 512 * 1024,
  catalog: 16 * 1024 * 1024,
  item: 2 * 1024 * 1024,
};
export type DownloadDescriptor = {
  path: string;
  byteLength: number;
  sha256: string;
};
export type DailyDescriptor = DownloadDescriptor & {
  schemaVersion: 1;
  version: number;
  itemCount: number;
};
export type ReminderDescriptor = DownloadDescriptor & {
  schemaVersion: 1;
  catalogVersion: string;
  locale: 'vi-VN';
  templateCount: number;
};
export type AppRelease = {
  latestVersion: string;
  latestBuild: number;
  /** Publisher-supplied Store listing. Older cached manifests may omit it. */
  storeUrl?: string | null;
  /** Missing is optional update; mandatory policy still yields to a sufficient installed native build. */
  forceUpdate?: boolean;
  /** Minimum supported release is independent of the latest optional update; compare its native build at enforcement time. */
  minSupportedVersion?: string | null;
  minSupportedBuild?: number | null;
};
export type LearningPack = DownloadDescriptor & {
  id: string;
  level: LearningLevel | 'all';
  kind: 'lesson' | 'deck' | 'all';
  uncompressedByteLength: number;
  itemCount: number;
  catalogSha256: string;
};
export type Announcement = {
  id: string;
  kind: 'news' | 'app' | 'learning-content';
  publishedAt: string;
  vi: { title: string; message: string };
  en: { title: string; message: string };
};
export type UpdateManifest = {
  schemaVersion: 1;
  revision: number;
  app: { ios: AppRelease | null; android: AppRelease | null };
  learningContent: DownloadDescriptor & {
    catalogVersion: string;
    lessonCount: number;
    deckCount: number;
    packs?: LearningPack[];
  };
  dailyContent?: DailyDescriptor;
  studyReminders?: ReminderDescriptor;
  announcements: Announcement[];
};
export type RemoteItem = {
  id: string;
  kind: 'lesson' | 'deck';
  version: number;
  level: LearningLevel;
  title: string;
  topicIds: string[];
  descriptionVi: string;
  count: number;
  download: DownloadDescriptor;
};
export type RemoteCatalog = { catalogVersion: string; items: RemoteItem[] };

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('invalid');
  return value as Record<string, unknown>;
}
export function text(value: unknown, max = 2000): string {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > max ||
    /[<>]/u.test(value) ||
    (typeof value === 'string' &&
      [...value].some(
        c => c.charCodeAt(0) < 32 && !['\t', '\n', '\r'].includes(c),
      ))
  )
    throw new Error('invalid');
  return value;
}
export function integer(
  value: unknown,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  )
    throw new Error('invalid');
  return value;
}
export function list(value: unknown, max = 10000): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new Error('invalid');
  return value;
}
export function identity(value: unknown): string {
  const id = text(value, 100);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(id)) throw new Error('invalid');
  return id;
}
/** Accept only literal relative paths; reject encoded separators, queries and traversal before URL resolution. */
export function relativePath(value: unknown): string {
  const path = text(value, 400);
  if (
    !/^[a-zA-Z0-9_./-]+\.json$/.test(path) ||
    path.startsWith('/') ||
    path.split('/').some(p => !p || p === '.' || p === '..')
  )
    throw new Error('invalidPath');
  return path;
}
function descriptor(value: unknown, cap: number): DownloadDescriptor {
  const d = object(value);
  const hash = text(d.sha256, 64);
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('invalidHash');
  return {
    path: relativePath(d.path),
    byteLength: integer(d.byteLength, 1, cap),
    sha256: hash,
  };
}
/** Daily paths stay within the same pinned Assets root; old manifests may omit the descriptor. */
/** Optional T23 extension: malformed reminder metadata cannot invalidate app policy or learning sections. */
export function parseReminderDescriptor(
  value: unknown,
): ReminderDescriptor | undefined {
  if (value === undefined) return undefined;
  try {
    const d = object(value),
      result = descriptor(d, 512 * 1024);
    const version = text(d.catalogVersion, 40);
    if (
      d.schemaVersion !== 1 ||
      d.locale !== 'vi-VN' ||
      !/^\d+\.\d+\.\d+$/.test(version) ||
      !result.path.startsWith('study-reminders/vi/')
    )
      return undefined;
    return {
      ...result,
      schemaVersion: 1,
      catalogVersion: version,
      locale: 'vi-VN',
      templateCount: integer(d.templateCount, 1, 1000),
    };
  } catch {
    return undefined;
  }
}
function dailyDescriptor(value: unknown): DailyDescriptor {
  const d = object(value),
    result = descriptor(d, 2 * 1024 * 1024);
  if (
    d.schemaVersion !== 1 ||
    !result.path.startsWith('daily-content/en-vi/') ||
    !/^daily-content\/en-vi\/v[1-9][0-9]*-[a-f0-9]{64}\.json$/.test(
      result.path,
    ) ||
    result.path !== `daily-content/en-vi/v${d.version}-${result.sha256}.json`
  )
    throw new Error('invalidDailyDescriptor');
  return {
    ...result,
    schemaVersion: 1,
    version: integer(d.version),
    itemCount: integer(d.itemCount, 1, 5000),
  };
}
/** Store navigation is limited to HTTPS listings; metadata cannot launch arbitrary schemes or hosts. */
function storeUrl(value: unknown, platform: 'ios' | 'android'): string | null {
  if (value === null) return null;
  const url = text(value, 500);
  const allowed =
    platform === 'android'
      ? /^https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.danik\.gstudy\.en(?:&(?:hl|gl)=[a-zA-Z_-]+)*$/.test(
          url,
        )
      : /^https:\/\/apps\.apple\.com\/(?:[a-z]{2}\/)?app\/(?:[a-zA-Z0-9_-]+\/)?id[1-9][0-9]*$/.test(
          url,
        );
  if (!allowed || /\s/.test(url)) throw new Error('invalidStoreUrl');
  return url;
}
function appVersion(value: unknown): string {
  const version = text(value, 40);
  if (
    !/^\d+\.\d+(?:\.\d+)?$/.test(version) ||
    !version.split('.').every(part => Number.isSafeInteger(Number(part)))
  )
    throw new Error('invalidVersion');
  return version;
}
function versionAfter(a: string, b: string): boolean {
  const left = a.split('.').map(Number),
    right = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference) return difference > 0;
  }
  return false;
}
function release(
  value: unknown,
  platform: 'ios' | 'android',
): AppRelease | null {
  if (value === null) return null;
  const r = object(value);
  const version = appVersion(r.latestVersion);
  const build = integer(r.latestBuild);
  if (r.forceUpdate !== undefined && typeof r.forceUpdate !== 'boolean')
    throw new Error('invalidForceUpdate');
  const url =
    r.storeUrl === undefined ? undefined : storeUrl(r.storeUrl, platform);
  if (r.forceUpdate === true && !url)
    throw new Error('forceUpdateNeedsStoreUrl');
  let minimum: Pick<AppRelease, 'minSupportedVersion' | 'minSupportedBuild'> =
    {};
  if (
    r.minSupportedVersion !== undefined ||
    r.minSupportedBuild !== undefined
  ) {
    if (r.minSupportedVersion === null && r.minSupportedBuild === null) {
      if (r.forceUpdate === true) throw new Error('forceUpdateNeedsMinimum');
      minimum = { minSupportedVersion: null, minSupportedBuild: null };
    } else {
      const minVersion = appVersion(r.minSupportedVersion);
      const minBuild = integer(r.minSupportedBuild, 1, build);
      if (versionAfter(minVersion, version))
        throw new Error('invalidMinimumVersion');
      minimum = {
        minSupportedVersion: minVersion,
        minSupportedBuild: minBuild,
      };
    }
  }
  return {
    latestVersion: version,
    latestBuild: build,
    ...(url === undefined ? {} : { storeUrl: url }),
    ...(r.forceUpdate === undefined ? {} : { forceUpdate: r.forceUpdate }),
    ...minimum,
  };
}
function localized(value: unknown) {
  const v = object(value);
  return { title: text(v.title, 120), message: text(v.message, 2000) };
}
function packs(
  value: unknown,
  catalogHash: string,
): LearningPack[] | undefined {
  if (value === undefined) return undefined;
  const seen = new Set<string>();
  return list(value, 11).map(input => {
    const p = object(input),
      id = identity(p.id),
      path = text(p.path, 400),
      sha256 = text(p.sha256, 64);
    if (
      seen.has(id) ||
      (p.level !== 'all' && !isLearningLevel(p.level)) ||
      (p.kind !== 'all' && p.kind !== 'lesson' && p.kind !== 'deck') ||
      !/^[a-f0-9]{64}$/.test(sha256) ||
      !/^[a-z0-9-]+$/.test(id) ||
      !id.endsWith(sha256) ||
      path !== `learning-content/en-vi/packs/${id}.json.gz` ||
      p.catalogSha256 !== catalogHash
    )
      throw new Error('invalidPack');
    seen.add(id);
    return {
      id,
      level: p.level,
      kind: p.kind,
      path,
      byteLength: integer(p.byteLength, 1, 32 * 1024 * 1024),
      sha256,
      uncompressedByteLength: integer(
        p.uncompressedByteLength,
        1,
        128 * 1024 * 1024,
      ),
      itemCount: integer(p.itemCount, 1, 20000),
      catalogSha256: catalogHash,
    };
  });
}
function json(raw: string, cap: number): unknown {
  if (encodeUtf8(raw).length > cap) throw new Error('tooLarge');
  return JSON.parse(raw);
}
export function parseManifest(raw: string): UpdateManifest {
  const m = object(json(raw, updateLimits.manifest));
  if (m.schemaVersion !== 1) throw new Error('incompatible');
  const app = object(m.app),
    content = object(m.learningContent);
  const seen = new Set<string>();
  const announcements = list(m.announcements, 100).map(
    (value): Announcement => {
      const a = object(value),
        id = identity(a.id);
      if (
        seen.has(id) ||
        (a.kind !== 'news' && a.kind !== 'app' && a.kind !== 'learning-content')
      )
        throw new Error('invalid');
      seen.add(id);
      const publishedAt = text(a.publishedAt, 40);
      if (
        !/^\d{4}-\d{2}-\d{2}(?:T.+)?$/.test(publishedAt) ||
        !Number.isFinite(Date.parse(publishedAt))
      )
        throw new Error('invalidDate');
      return {
        id,
        kind: a.kind,
        publishedAt,
        vi: localized(a.vi),
        en: localized(a.en),
      };
    },
  );
  return {
    schemaVersion: 1,
    revision: integer(m.revision),
    app: {
      ios: release(app.ios, 'ios'),
      android: release(app.android, 'android'),
    },
    learningContent: {
      ...descriptor(content, updateLimits.catalog),
      catalogVersion: identity(content.catalogVersion),
      lessonCount: integer(content.lessonCount, 0, 10000),
      deckCount: integer(content.deckCount, 0, 10000),
      ...(content.packs === undefined
        ? {}
        : { packs: packs(content.packs, text(content.sha256, 64)) }),
    },
    ...(m.dailyContent === undefined
      ? {}
      : { dailyContent: dailyDescriptor(m.dailyContent) }),
    studyReminders: parseReminderDescriptor(m.studyReminders),
    announcements,
  };
}
/** Descriptor indexes are distinct from T21's fully materialized catalog. Versions remain numeric on the wire. */
export function parseRemoteCatalog(
  raw: string,
  manifest: UpdateManifest,
): RemoteCatalog {
  verifyDownload(raw, manifest.learningContent);
  const c = object(json(raw, updateLimits.catalog));
  if (
    c.schemaVersion !== 1 ||
    c.targetLanguage !== 'en' ||
    c.explanationLanguage !== 'vi' ||
    c.internalOnly === true ||
    c.releaseEligible === false ||
    c.catalogVersion !== manifest.learningContent.catalogVersion
  )
    throw new Error('incompatible');
  const items: RemoteItem[] = [];
  const seen = new Set<string>();
  for (const kind of ['lesson', 'deck'] as const) {
    const values = list(kind === 'lesson' ? c.lessons : c.decks);
    if (
      values.length !==
      (kind === 'lesson'
        ? manifest.learningContent.lessonCount
        : manifest.learningContent.deckCount)
    )
      throw new Error('countMismatch');
    for (const value of values) {
      const v = object(value),
        id = identity(kind === 'lesson' ? v.lessonId : v.deckId);
      if (seen.has(`${kind}:${id}`) || !isLearningLevel(v.level))
        throw new Error('invalid');
      seen.add(`${kind}:${id}`);
      const topics = list(v.topicIds, 20).map(identity);
      if (!topics.length || new Set(topics).size !== topics.length)
        throw new Error('invalid');
      items.push({
        id,
        kind,
        version: integer(v.version),
        level: v.level,
        title: text(v.title, 120),
        topicIds: topics,
        descriptionVi: kind === 'lesson' ? text(v.descriptionVi) : '',
        count: integer(
          kind === 'lesson' ? v.wordCount : v.entryCount,
          1,
          30000,
        ),
        download: descriptor(v.download, updateLimits.item),
      });
    }
  }
  return { catalogVersion: identity(c.catalogVersion), items };
}
export function verifyDownload(raw: string, d: DownloadDescriptor) {
  const bytes = encodeUtf8(raw);
  if (bytes.length !== d.byteLength || sha256Hex(bytes) !== d.sha256)
    throw new Error('integrity');
}
/** Key order is not payload identity; unknown wire fields still participate in revision consistency checks. */
export function canonicalJson(raw: string): string {
  const sorted = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sorted)
      : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, value]) => [k, sorted(value)]),
        )
      : v;
  return JSON.stringify(sorted(JSON.parse(raw)));
}
export function itemUrl(manifest: UpdateManifest, item: RemoteItem) {
  const catalogPath = relativePath(manifest.learningContent.path);
  return (
    assetsRoot +
    catalogPath.slice(0, catalogPath.lastIndexOf('/') + 1) +
    relativePath(item.download.path)
  );
}
