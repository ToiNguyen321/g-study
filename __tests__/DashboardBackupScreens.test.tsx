/// <reference types="node" />
import { Alert, TextInput } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { act } from 'react-test-renderer';

import { translate } from '@/locales/i18n';

import App from '../App';
import { openTestDatabase } from '../test-utils/open-test-database';
import { findByRole, findNative, press, render } from '../test-utils/render';

const mockConnection = openTestDatabase();
const mockExportBackupFile = jest.fn<Promise<boolean>, [string, string]>();
const mockPickBackupFile = jest.fn<Promise<string | null>, []>();
const mockAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyMedia', () => ({
  readAudio: jest.fn(),
  writeAudio: jest.fn().mockResolvedValue(undefined),
  remove: jest.fn().mockResolvedValue(undefined),
  removeRecording: jest.fn().mockResolvedValue(undefined),
  exportBackupFile: (filename: string, base64: string) =>
    mockExportBackupFile(filename, base64),
  pickBackupFile: () => mockPickBackupFile(),
}));

afterAll(() => {
  mockAlert.mockRestore();
  mockConnection.close();
});

beforeEach(() => {
  mockExportBackupFile.mockReset().mockResolvedValue(true);
  mockPickBackupFile.mockReset().mockResolvedValue(null);
  mockAlert.mockClear();
});

async function click(root: ReactTestInstance, id: string) {
  const [node] = findNative(root, id);
  if (!node) throw new Error(`Expected action ${id}.`);
  await press(node);
}

async function enter(root: ReactTestInstance, id: string, text: string) {
  const input = root
    .findAllByType(TextInput)
    .find(item => item.props.testID === id);
  if (!input) throw new Error(`Expected input ${id}.`);
  await act(async () => input.props.onChangeText(text));
}

test('S01/S08/S16/S17/S19: năm tab, cài đặt học tập (chặn goal sai), tiến độ thật và luồng backup/restore O02', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);

  // Today starts with 0 counts and empty CTA.
  expect(findNative(root, 'today.due.value')[0].props.children).toBe('0');
  expect(findNative(root, 'today.active.value')[0].props.children).toBe('0');
  expect(findNative(root, 'today.empty')).toHaveLength(1);

  // Progress is a stack detail opened from Home. Settings is the fifth root tab.
  const [, , , practiceTab] = findByRole(root, 'tab');
  await click(root, 'analytics.home.progress');
  expect(findNative(root, 'progress.screen.root')).toHaveLength(1);
  expect(
    findNative(root, 'analytics.tab.overview')[0].props.accessibilityState
      .selected,
  ).toBe(true);

  // Return to Home and enter root Settings, preserving review-goal behavior.
  await click(root, 'progress.header.back');
  await click(root, 'navigation.tab.settings');
  expect(findNative(root, 'settings.screen.root')).toHaveLength(1);
  await click(root, 'settings.study.open');
  expect(
    findNative(root, 'settings.learning.autoSaveHighlights.on')[0].props
      .accessibilityState.selected,
  ).toBe(true);
  await click(root, 'settings.learning.autoSaveHighlights.off');
  expect(
    findNative(root, 'settings.learning.autoSaveHighlights.off')[0].props
      .accessibilityState.selected,
  ).toBe(true);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT auto_save_highlighted_vocabulary FROM app_settings',
      )
    ).rows,
  ).toEqual([{ auto_save_highlighted_vocabulary: 0 }]);
  await enter(root, 'settings.learning.goal', '0');
  await click(root, 'settings.learning.save');
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.children === translate('settings.learning.goalError'),
    ),
  ).toHaveLength(1);

  await enter(root, 'settings.learning.goal', '35');
  await click(root, 'settings.learning.save');
  expect(findNative(root, 'settings.learning.saved')).toHaveLength(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT daily_review_goal, preferred_voice FROM language_profiles',
      )
    ).rows,
  ).toEqual([{ daily_review_goal: 35, preferred_voice: null }]);

  await click(root, 'settings.study.header.back');
  // Open Backup/Restore screen from Settings -> export archive -> cancel picker safely -> restore with O02 confirm.
  await click(root, 'settings.data.backup');
  expect(findNative(root, 'backup.screen.root')).toHaveLength(1);
  await click(root, 'backup.export');
  expect(mockExportBackupFile).toHaveBeenCalledTimes(1);
  expect(findNative(root, 'backup.status')[0].props.children).toBe(
    translate('backup.exportSuccess'),
  );
  const [, exportedBase64] = mockExportBackupFile.mock.calls[0];

  // Cancel picker does not show an error.
  mockPickBackupFile.mockResolvedValueOnce(null);
  await click(root, 'backup.pick');
  expect(findNative(root, 'backup.error')).toHaveLength(0);

  mockPickBackupFile.mockResolvedValueOnce('bm90LWEtYmFja3Vw');
  await click(root, 'backup.pick');
  expect(findNative(root, 'backup.error')).toHaveLength(1);
  expect(findNative(root, 'backup.restore')).toHaveLength(0);
  expect(mockAlert).not.toHaveBeenCalled();

  // Picking only previews the archive; confirmation opens immediately on Restore,
  // outside the scroll view. Cancel and stale dialog callbacks must not mutate data.
  await mockConnection.database.execute(
    'UPDATE language_profiles SET daily_review_goal = ?',
    [40],
  );
  mockPickBackupFile.mockResolvedValueOnce(exportedBase64);
  await click(root, 'backup.pick');
  expect(findNative(root, 'backup.preview')).toHaveLength(1);
  expect(mockAlert).not.toHaveBeenCalled();
  await click(root, 'backup.restore');
  await click(root, 'backup.restore');
  expect(mockAlert).toHaveBeenCalledTimes(1);
  expect(findNative(root, 'backup.confirm')).toHaveLength(0);
  expect(mockAlert.mock.calls[0].slice(0, 2)).toEqual([
    translate('backup.confirmTitle'),
    translate('backup.confirmDescription'),
  ]);
  await act(async () =>
    mockAlert.mock.calls[0][2]
      ?.find(button => button.style === 'cancel')
      ?.onPress?.(),
  );
  expect(
    (
      await mockConnection.database.execute(
        'SELECT daily_review_goal FROM language_profiles',
      )
    ).rows,
  ).toEqual([{ daily_review_goal: 40 }]);
  await click(root, 'backup.restore');
  const offscreen = mockAlert.mock.calls[mockAlert.mock.calls.length - 1];
  await click(root, 'backup.header.back');
  await act(async () =>
    offscreen[2]?.find(button => button.style === 'destructive')?.onPress?.(),
  );
  expect(
    (
      await mockConnection.database.execute(
        'SELECT daily_review_goal FROM language_profiles',
      )
    ).rows,
  ).toEqual([{ daily_review_goal: 40 }]);
  await click(root, 'settings.data.backup');
  mockPickBackupFile.mockResolvedValueOnce(exportedBase64);
  await click(root, 'backup.pick');
  await click(root, 'backup.restore');
  const stale = mockAlert.mock.calls[mockAlert.mock.calls.length - 1];
  await click(root, 'backup.pick'); // canceling a new picker invalidates the old popup
  await act(async () =>
    stale[2]?.find(button => button.style === 'destructive')?.onPress?.(),
  );
  expect(
    (
      await mockConnection.database.execute(
        'SELECT daily_review_goal FROM language_profiles',
      )
    ).rows,
  ).toEqual([{ daily_review_goal: 40 }]);
  await click(root, 'backup.restore');
  // An old dismiss event cannot dismiss or authorize a newer confirmation.
  stale[3]?.onDismiss?.();
  const confirm = mockAlert.mock.calls[
    mockAlert.mock.calls.length - 1
  ][2]?.find(button => button.style === 'destructive');
  expect(confirm).toBeDefined();
  await act(async () => {
    const restoring = confirm?.onPress?.();
    confirm?.onPress?.();
    await restoring;
  });
  expect(
    (
      await mockConnection.database.execute(
        'SELECT daily_review_goal FROM language_profiles',
      )
    ).rows,
  ).toEqual([{ daily_review_goal: 35 }]);
  expect(findNative(root, 'backup.status')[0].props.children).toBe(
    translate('backup.restoreSuccess'),
  );

  await click(root, 'backup.header.back');
  expect(findNative(root, 'settings.header.back')).toHaveLength(0);

  // Switch to Practice tab -> shows empty state when no materials exist.
  await press(practiceTab);
  expect(findNative(root, 'practice.screen.root')).toHaveLength(1);
  expect(findNative(root, 'practice.empty')).toHaveLength(1);
});
