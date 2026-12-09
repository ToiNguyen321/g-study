import type {
  Announcement,
  RemoteCatalog,
  RemoteItem,
  UpdateManifest,
  AppRelease,
} from './contract';
import { object, text, identity, integer } from './contract';

export type CatalogDiff = {
  available: number | null;
  added: number;
  updated: number;
  removed: number;
};
export type UpdateNotice = {
  id: string;
  kind: Announcement['kind'];
  publishedAt: string;
  vi: { title: string; message: string };
  en: { title: string; message: string };
  read: boolean;
  dismissed: boolean;
};

/** Stable platform/build identity prevents a new manifest revision from advertising the same app release again. */
export function buildAppNotice(
  platform: string,
  release: AppRelease,
  at: string,
): UpdateNotice {
  return {
    id: `app:${platform}:${release.latestBuild}`,
    kind: 'app',
    publishedAt: at,
    vi: {
      title: 'Có phiên bản app mới',
      message: `GStudy English ${release.latestVersion} (${release.latestBuild})`,
    },
    en: {
      title: 'App update available',
      message: `GStudy English ${release.latestVersion} (${release.latestBuild})`,
    },
    read: false,
    dismissed: false,
  };
}

/** Compare identities and versions, never total-count subtraction. Removed items never trigger user-data deletion. */
export function diffCatalog(
  previous: RemoteCatalog | null,
  next: RemoteCatalog,
): CatalogDiff {
  if (!previous)
    return { available: next.items.length, added: 0, updated: 0, removed: 0 };
  const old = new Map(
    previous.items.map(item => [`${item.kind}:${item.id}`, item]),
  );
  let added = 0,
    updated = 0;
  for (const item of next.items) {
    const key = `${item.kind}:${item.id}`,
      before = old.get(key);
    if (!before) added++;
    else if (before.version !== item.version) updated++;
    else if (
      before.download.sha256 !== item.download.sha256 ||
      before.download.byteLength !== item.download.byteLength
    )
      throw new Error('immutableVersionChanged');
    old.delete(key);
  }
  return { available: null, added, updated, removed: old.size };
}

export function buildNotices(
  manifest: UpdateManifest,
  diff: CatalogDiff,
  at: string,
): UpdateNotice[] {
  const notices: UpdateNotice[] = manifest.announcements.map(a => ({
    ...a,
    id: `announcement:${a.id}`,
    read: false,
    dismissed: false,
  }));
  if (diff.available !== null || diff.added || diff.updated) {
    notices.push({
      id: `assets:${manifest.revision}:learning-content`,
      kind: 'learning-content',
      publishedAt: at,
      vi: {
        title: 'Học liệu',
        message:
          diff.available !== null
            ? `${diff.available} học liệu khả dụng để tải theo nhu cầu.`
            : `${diff.added} học liệu mới, ${diff.updated} học liệu có bản cập nhật.`,
      },
      en: {
        title: 'Learning content',
        message:
          diff.available !== null
            ? `${diff.available} learning items available to download.`
            : `${diff.added} new items, ${diff.updated} updated items.`,
      },
      read: false,
      dismissed: false,
    });
  }
  return notices;
}

/** Revalidate persisted payloads; local read/dismiss state is device-scoped and never enters F08 backups. */
export function decodeNotice(
  raw: string,
  read: boolean,
  dismissed: boolean,
): UpdateNotice {
  const n = object(JSON.parse(raw));
  const id = text(n.id, 180);
  if (n.kind !== 'news' && n.kind !== 'app' && n.kind !== 'learning-content')
    throw new Error('invalid');
  const localized = (v: unknown) => {
    const l = object(v);
    return { title: text(l.title, 160), message: text(l.message, 4000) };
  };
  return {
    id,
    kind: n.kind,
    publishedAt: text(n.publishedAt, 40),
    vi: localized(n.vi),
    en: localized(n.en),
    read,
    dismissed,
  };
}

/** Native build metadata must be usable before advertising an update. URL configuration is independent of payload data. */
export function availableAppUpdate(
  manifest: UpdateManifest | null,
  platform: string,
  installed?: { version?: string; build?: string },
) {
  if (
    !installed?.version ||
    !/^\d+\.\d+(?:\.\d+)?$/.test(installed.version) ||
    !installed.build ||
    !/^\d+$/.test(installed.build)
  )
    return null;
  const build = Number(installed.build);
  if (!Number.isSafeInteger(build) || build < 1) return null;
  const release =
    platform === 'ios'
      ? manifest?.app.ios
      : platform === 'android'
      ? manifest?.app.android
      : null;
  return release && release.latestBuild > build ? release : null;
}

/** A successful native upgrade always supersedes cached mandatory policy, even offline.
 * Compare the minimum supported native build, not the latest optional build or marketing-version strings.
 * Cached legacy policies without a minimum retain their original latest-build requirement.
 * Unknown native build cannot prove the requirement has been met.
 */
export function requiredAppUpdate(
  manifest: UpdateManifest | null,
  platform: string,
  installed?: { build?: string },
): AppRelease | null {
  const release =
    platform === 'ios'
      ? manifest?.app.ios
      : platform === 'android'
      ? manifest?.app.android
      : null;
  if (!release?.forceUpdate) return null;
  const build =
    installed?.build && /^\d+$/.test(installed.build)
      ? Number(installed.build)
      : null;
  return build !== null &&
    Number.isSafeInteger(build) &&
    build >= (release.minSupportedBuild ?? release.latestBuild)
    ? null
    : release;
}

export function installedItemKey(
  item: Pick<RemoteItem, 'id' | 'kind' | 'version'>,
) {
  return `${identity(item.kind)}:${identity(item.id)}:${integer(item.version)}`;
}
