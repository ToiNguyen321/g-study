import type { LearningLevel } from '@/domain/learning/content';
import { isLearningLevel } from '@/domain/learning/content';
import {
  identity,
  integer,
  list,
  object,
  text,
  verifyDownload,
} from '@/domain/remote-updates/contract';
import type { DailyDescriptor } from '@/domain/remote-updates/contract';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';

export const dailyContentCap = 2 * 1024 * 1024;
export const dailyTypes = [
  'motivation',
  'humor',
  'life',
  'expression',
  'learning-tip',
] as const;
export type DailyItem = {
  id: string;
  version: number;
  type: (typeof dailyTypes)[number];
  level: LearningLevel | null;
  text: string;
  translation: string;
  enabled: boolean;
  displayDate?: string;
};
export type DailyPack = {
  schemaVersion: 1;
  version: number;
  items: DailyItem[];
};
export type DailySnapshot = DailyItem & { localDate: string };
export type DailyPreferences = { enabled: boolean; showTranslation: boolean };
/** Product decision 2026-12-09: lightweight content updates on any connection; never learning payloads. */
export const defaultDailyPreferences: DailyPreferences = {
  enabled: true,
  showTranslation: true,
};
export function validLocalDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === v;
}
/** Calendar day follows device timezone, not UTC. Clock is injected by the service. */
export function localDate(now: Date): string {
  return `${now.getFullYear().toString().padStart(4, '0')}-${(
    now.getMonth() + 1
  )
    .toString()
    .padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;
}
export function parseDailyItem(value: unknown): DailyItem {
  const i = object(value);
  if (
    !dailyTypes.includes(i.type as DailyItem['type']) ||
    (i.level !== null && !isLearningLevel(i.level)) ||
    typeof i.enabled !== 'boolean' ||
    (i.displayDate !== undefined && !validLocalDate(i.displayDate))
  )
    throw new Error('invalidDailyItem');
  const en = text(i.text, 500),
    vi = text(i.translation, 500);
  if (/https?:\/\/|[\r\n\t]/i.test(en + vi))
    throw new Error('invalidDailyText');
  return {
    id: identity(i.id),
    version: integer(i.version),
    type: i.type as DailyItem['type'],
    level: i.level,
    text: en,
    translation: vi,
    enabled: i.enabled,
    ...(i.displayDate === undefined ? {} : { displayDate: i.displayDate }),
  };
}
/** Reject the entire pack on any invalid member, approval, hash, duplicate or assignment. */
export function parseDailyPack(
  raw: string,
  descriptor?: DailyDescriptor,
): DailyPack {
  if (encodeUtf8(raw).length > dailyContentCap) throw new Error('tooLarge');
  if (descriptor) verifyDownload(raw, descriptor);
  const p = object(JSON.parse(raw));
  if (p.schemaVersion !== 1) throw new Error('incompatible');
  const version = integer(p.version),
    ids = new Set<string>(),
    dates = new Set<string>();
  const items = list(p.items, 5000).map(value => {
    const item = parseDailyItem(value),
      prov = object(object(value).provenance);
    if (
      ids.has(item.id) ||
      (item.enabled && item.displayDate && dates.has(item.displayDate))
    )
      throw new Error('duplicateDaily');
    ids.add(item.id);
    if (item.enabled && item.displayDate) dates.add(item.displayDate);
    text(prov.sourceName, 200);
    text(prov.attribution, 500);
    text(prov.authoringMethod, 200);
    text(prov.reviewer, 200);
    if (
      prov.rightsStatus !== 'confirmed' ||
      !['ai-reviewed', 'approved'].includes(String(prov.reviewStatus)) ||
      prov.releaseEligible !== true ||
      prov.vietnamLegalContent !== 'passed' ||
      !validLocalDate(prov.reviewedAt)
    )
      throw new Error('unreviewedDaily');
    return item;
  });
  if (
    descriptor &&
    (descriptor.version !== version || descriptor.itemCount !== items.length)
  )
    throw new Error('dailyMismatch');
  return { schemaVersion: 1, version, items };
}
/** Compact usage is retained for the full pool even when complete dated snapshots are trimmed. */
export function parseDailyRotation(raw: string): Record<string, string> {
  if (raw.length > 700000) throw new Error('invalidRotation');
  const value = object(JSON.parse(raw)),
    entries = Object.entries(value);
  if (entries.length > 5000) throw new Error('invalidRotation');
  return Object.fromEntries(
    entries.map(([id, date]) => {
      identity(id);
      if (!validLocalDate(date)) throw new Error('invalidRotation');
      return [id, date];
    }),
  );
}
/** Existing date snapshot wins even after level/pack/timezone changes. LRU avoids repeats until the eligible pool is exhausted. */
export function selectDaily(
  pack: DailyPack,
  date: string,
  level: LearningLevel | null,
  history: DailySnapshot[],
  rotation: Record<string, string> = {},
): DailySnapshot | null {
  if (!validLocalDate(date)) throw new Error('invalidDate');
  const existing = history.find(i => i.localDate === date);
  if (existing) return existing;
  const assigned = pack.items.find(i => i.enabled && i.displayDate === date);
  if (assigned) return { ...assigned, localDate: date };
  const available = pack.items.filter(i => i.enabled && !i.displayDate);
  const preferred = level
    ? available.filter(i => i.level === level)
    : available;
  const pool = preferred.length ? preferred : available;
  const used = new Map<string, string>(Object.entries(rotation));
  for (const previous of history)
    if ((used.get(previous.id) ?? '') < previous.localDate)
      used.set(previous.id, previous.localDate);
  const ranked = pool.map(item => ({
    item,
    last: used.get(item.id) ?? '',
    tie: sha256Hex(encodeUtf8(`${date}:${item.id}`)),
  }));
  const item = ranked.sort(
    (a, b) => a.last.localeCompare(b.last) || a.tie.localeCompare(b.tie),
  )[0]?.item;
  return item ? { ...item, localDate: date } : null;
}
