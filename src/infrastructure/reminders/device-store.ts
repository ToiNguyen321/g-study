import { parseReminderDescriptor } from '@/domain/remote-updates/contract';
import type { ReminderContentStore } from '@/domain/reminders/remote-content';
import type {
  ReminderPreferences,
  ReminderTap,
  ReminderSelection,
} from '@/domain/reminders/reminders';
import {
  validReminderTime,
  defaultReminders,
  isReminderTarget,
  validReminderWindow,
  validReminderDailyLimit,
} from '@/domain/reminders/reminders';

type StoredReminders = {
  preferences: ReminderPreferences | null;
  pendingError: boolean;
  permissionAsked: boolean;
  hasAutoRequestedStudyNotificationPermission?: boolean;
  zone: string;
  selections?: ReminderSelection[];
  planSignature?: string;
};
export const emptyReminderStore: StoredReminders = {
  preferences: null,
  pendingError: false,
  permissionAsked: false,
  zone: '',
};
/** Device-only, excluded from iCloud/app learning backups. Fixed filenames, crash recovery slots, no user-controlled paths. */
async function files() {
  const fs = await import('react-native-fs');
  const root = `${fs.DocumentDirectoryPath}/gstudy-device-reminders`;
  await fs.mkdir(root, { NSURLIsExcludedFromBackupKey: true });
  return { fs, root };
}
type Slot = { sequence: number; value: unknown; index: number };
// RNFS moveFile cannot atomically replace an existing file on iOS. Two bounded slots retain
// the last complete value if a process dies during a write; never unlink the only good copy.
async function slots(name: 'preferences' | 'tap' | 'catalog') {
  const { fs, root } = await files();
  const values: Slot[] = [];
  let existing = 0;
  for (const index of [0, 1]) {
    const path = `${root}/${name}.${index}.json`;
    if (!(await fs.exists(path))) continue;
    existing++;
    const info = await fs.stat(path);
    if (info.size > (name === 'catalog' ? 600000 : 65536)) continue;
    const raw = await fs.readFile(path, 'utf8');
    try {
      const value = JSON.parse(raw) as { sequence?: unknown; value?: unknown };
      if (
        value &&
        typeof value.sequence === 'number' &&
        Number.isSafeInteger(value.sequence) &&
        value.sequence >= 0 &&
        'value' in value
      )
        values.push({ sequence: value.sequence, value: value.value, index });
    } catch {
      /* An interrupted slot is recoverable only when the other slot is complete. */
    }
  }
  if (existing > 0 && values.length === 0)
    throw new Error('Reminder storage needs recovery.');
  values.sort((a, b) => b.sequence - a.sequence);
  return { fs, root, latest: values[0] };
}
async function read(
  name: 'preferences' | 'tap' | 'catalog',
): Promise<unknown | null> {
  return (await slots(name)).latest?.value ?? null;
}
async function write(name: 'preferences' | 'tap' | 'catalog', value: unknown) {
  const { fs, root, latest } = await slots(name);
  const sequence = (latest?.sequence ?? 0) + 1;
  if (!Number.isSafeInteger(sequence))
    throw new Error('Reminder storage revision exhausted.');
  const index = latest ? 1 - latest.index : 0;
  await fs.writeFile(
    `${root}/${name}.${index}.json`,
    JSON.stringify({ sequence, value }),
    'utf8',
  );
}
function record(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Invalid reminder storage.');
  return raw as Record<string, unknown>;
}
export function parseReminderPreferences(raw: unknown): ReminderPreferences {
  const p = record(raw);
  if (
    typeof p.ownerId !== 'string' ||
    typeof p.languageProfileId !== 'string' ||
    typeof p.revision !== 'number' ||
    !Number.isSafeInteger(p.revision) ||
    p.revision < 0 ||
    (p.locale !== 'vi' && p.locale !== 'en')
  )
    throw new Error('Invalid reminder preferences.');
  for (const key of [
    'studyRemindersEnabled',
    'dailyStudyEnabled',
    'reviewEnabled',
  ]) {
    if (key in p && typeof p[key] !== 'boolean')
      throw new Error('Invalid reminder enabled preference.');
  }
  const base = defaultReminders({
    ownerId: p.ownerId,
    languageProfileId: p.languageProfileId,
  });
  const enabled =
    typeof p.studyRemindersEnabled === 'boolean'
      ? p.studyRemindersEnabled
      : typeof p.dailyStudyEnabled === 'boolean' ||
        typeof p.reviewEnabled === 'boolean'
      ? p.dailyStudyEnabled === true || p.reviewEnabled === true
      : true;
  const oldTime =
    p.reviewEnabled === true && p.dailyStudyEnabled !== true
      ? p.reviewLocalTime
      : p.dailyStudyLocalTime;
  const time = p.studyReminderLocalTime ?? oldTime;
  if (
    time !== undefined &&
    (typeof time !== 'string' || !validReminderTime(time))
  )
    throw new Error('Invalid reminder time.');
  let startHour = base.studyReminderStartHour,
    endHour = base.studyReminderEndHour;
  if ('studyReminderStartHour' in p || 'studyReminderEndHour' in p) {
    if (!validReminderWindow(p.studyReminderStartHour, p.studyReminderEndHour))
      throw new Error('Invalid reminder window.');
    startHour = Number(p.studyReminderStartHour);
    endHour = Number(p.studyReminderEndHour);
  } else if (typeof time === 'string') {
    // Preserve the old main hour as the window's end; discard minutes once on migration.
    // Quiet-hour legacy values keep the previous safe fallback (20h), never enable night notifications.
    endHour = time < '07:00' || time >= '22:00' ? 20 : Number(time.slice(0, 2));
    startHour = Math.min(8, endHour);
  }
  const legacyFrequency = p.studyReminderFrequency;
  if (
    legacyFrequency !== undefined &&
    legacyFrequency !== 'low' &&
    legacyFrequency !== 'moderate' &&
    legacyFrequency !== 'high'
  )
    throw new Error('Invalid reminder frequency.');
  // Removing the control must not increase the user's old low-frequency choice (one planned slot).
  const dailyLimit =
    p.studyReminderDailyLimit ?? (legacyFrequency === 'low' ? 1 : 3);
  if (!validReminderDailyLimit(dailyLimit))
    throw new Error('Invalid reminder daily limit.');
  return {
    ...base,
    studyRemindersEnabled: enabled,
    studyReminderStartHour: startHour,
    studyReminderEndHour: endHour,
    studyReminderDailyLimit: dailyLimit,
    revision: p.revision,
    locale: p.locale,
  };
}
/** Corrupt schedule metadata is rejected, never interpreted as delivery/completion evidence. */
export function parseReminderSelections(raw: unknown): ReminderSelection[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 80)
    throw new Error('Invalid reminder history.');
  return raw.map(value => {
    const item = record(value);
    if (
      typeof item.id !== 'string' ||
      typeof item.at !== 'number' ||
      !Number.isSafeInteger(item.at) ||
      typeof item.templateId !== 'string' ||
      typeof item.scenario !== 'string' ||
      !isReminderTarget(item.target)
    )
      throw new Error('Invalid reminder selection.');
    return {
      id: item.id,
      at: item.at,
      templateId: item.templateId,
      scenario: item.scenario,
      target: item.target,
    };
  });
}
export const reminderStore = {
  /** Remove device preference/tap slots after OS notifications were cancelled. */
  async reset() {
    const { fs, root } = await files();
    if (await fs.exists(root)) await fs.unlink(root);
  },
  async read(): Promise<StoredReminders> {
    const raw = await read('preferences');
    if (raw === null) return { ...emptyReminderStore };
    const s = record(raw);
    if (
      typeof s.pendingError !== 'boolean' ||
      typeof s.permissionAsked !== 'boolean' ||
      typeof s.zone !== 'string'
    )
      throw new Error('Invalid reminder storage.');
    return {
      preferences:
        s.preferences === null ? null : parseReminderPreferences(s.preferences),
      pendingError: s.pendingError,
      permissionAsked: s.permissionAsked,
      hasAutoRequestedStudyNotificationPermission:
        s.hasAutoRequestedStudyNotificationPermission === true ||
        s.permissionAsked,
      zone: s.zone,
      planSignature:
        typeof s.planSignature === 'string' ? s.planSignature : undefined,
      selections: parseReminderSelections(s.selections),
    };
  },
  write: (state: StoredReminders) => write('preferences', state),
  saveTap: (tap: ReminderTap) => write('tap', tap),
  async takeTap(): Promise<ReminderTap | null> {
    const value = await read('tap');
    if (value === null) return null;
    // Persist a consumed value instead of deleting; the headless handler never writes preferences.
    await write('tap', null);
    const tap = record(value);
    if (
      typeof tap.ownerId !== 'string' ||
      typeof tap.languageProfileId !== 'string' ||
      typeof tap.revision !== 'number' ||
      !Number.isSafeInteger(tap.revision) ||
      !isReminderTarget(tap.target)
    )
      return null;
    return {
      ownerId: tap.ownerId,
      languageProfileId: tap.languageProfileId,
      revision: tap.revision,
      target: tap.target,
      openReview: tap.openReview === true,
      materialId:
        typeof tap.materialId === 'string' ? tap.materialId : undefined,
      segmentId: typeof tap.segmentId === 'string' ? tap.segmentId : undefined,
      contentVersion:
        typeof tap.contentVersion === 'number' &&
        Number.isSafeInteger(tap.contentVersion)
          ? tap.contentVersion
          : undefined,
    };
  },
};

/** Atomic cache reuses crash recovery slots; invalidation before/after write prevents late activation. */
export const reminderContentStore: ReminderContentStore = {
  async read() {
    const value = await read('catalog');
    if (value === null) return null;
    const item = record(value);
    if (typeof item.raw !== 'string')
      throw new Error('Invalid reminder content cache.');
    // The remote parser validates the complete descriptor and payload again before activation.
    const descriptor = parseReminderDescriptor(item.descriptor);
    if (!descriptor) throw new Error('Invalid reminder descriptor cache.');
    return { raw: item.raw, descriptor };
  },
  async write(cache, valid) {
    if (!valid()) throw new Error('canceled');
    await write('catalog', cache);
    if (!valid()) throw new Error('canceled');
  },
};
