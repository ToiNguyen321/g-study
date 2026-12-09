import type {
  ReminderPreferences,
  ReminderTap,
} from '@/domain/reminders/reminders';
import { validReminderTime } from '@/domain/reminders/reminders';

type StoredReminders = {
  preferences: ReminderPreferences | null;
  pendingError: boolean;
  permissionAsked: boolean;
  zone: string;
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
async function slots(name: 'preferences' | 'tap') {
  const { fs, root } = await files();
  const values: Slot[] = [];
  let existing = 0;
  for (const index of [0, 1]) {
    const path = `${root}/${name}.${index}.json`;
    if (!(await fs.exists(path))) continue;
    existing++;
    const info = await fs.stat(path);
    if (info.size > 8192) continue;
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
async function read(name: 'preferences' | 'tap'): Promise<unknown | null> {
  return (await slots(name)).latest?.value ?? null;
}
async function write(name: 'preferences' | 'tap', value: unknown) {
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
    typeof p.dailyStudyEnabled !== 'boolean' ||
    typeof p.reviewEnabled !== 'boolean' ||
    typeof p.dailyStudyLocalTime !== 'string' ||
    !validReminderTime(p.dailyStudyLocalTime) ||
    typeof p.reviewLocalTime !== 'string' ||
    !validReminderTime(p.reviewLocalTime) ||
    typeof p.revision !== 'number' ||
    !Number.isSafeInteger(p.revision) ||
    p.revision < 0 ||
    (p.locale !== 'vi' && p.locale !== 'en')
  )
    throw new Error('Invalid reminder preferences.');
  return {
    ownerId: p.ownerId,
    languageProfileId: p.languageProfileId,
    dailyStudyEnabled: p.dailyStudyEnabled,
    dailyStudyLocalTime: p.dailyStudyLocalTime,
    reviewEnabled: p.reviewEnabled,
    reviewLocalTime: p.reviewLocalTime,
    revision: p.revision,
    locale: p.locale,
  };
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
      zone: s.zone,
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
      (tap.target !== 'today' && tap.target !== 'review')
    )
      return null;
    return {
      ownerId: tap.ownerId,
      languageProfileId: tap.languageProfileId,
      revision: tap.revision,
      target: tap.target,
      openReview: tap.openReview === true,
    };
  },
};
