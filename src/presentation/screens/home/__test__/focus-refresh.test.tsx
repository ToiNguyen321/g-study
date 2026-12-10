import { useState } from 'react';
import { act } from 'react-test-renderer';

import type { TodaySummary } from '@/domain/entities/dashboard/dashboard';
import { HomeScreen } from '../index';
import { findNative, render } from '../../../../../test-utils/render';
import { localApp } from '@/di/local-app';
import { createUpdateChecker } from '@/domain/remote-updates/checker';

let mockFocused = true;
const mockToday = jest.fn();
const mockDashboard = { today: mockToday };
const mockLibrary = {};
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
  useNavigation: () => ({
    navigate: jest.fn(),
    getParent: () => undefined,
    isFocused: () => mockFocused,
  }),
}));
jest.mock('@/presentation/hooks/use-dashboard', () => ({
  useDashboard: () => mockDashboard,
}));
jest.mock('@/presentation/hooks/use-library', () => ({
  useLibrary: () => mockLibrary,
}));
jest.mock('@/app/local-workspace-provider', () => ({
  useLocalWorkspace: () => ({
    profile: { id: 'owner' },
    languageProfile: { id: 'en' },
    settings: { uiLocale: 'vi', onboardingCompleted: true },
  }),
}));
jest.mock('@/presentation/components/material-editor/overlay', () => ({
  useMaterialEditorOverlay: () => jest.fn(),
}));
jest.mock('@/presentation/features/analytics/goal-card', () => ({
  StudyGoalCard: () => null,
}));
// Daily card has independent real-App/SQLite flow coverage in daily-english.test.tsx.
jest.mock('../components/daily-english', () => ({
  DailyEnglishCard: () => null,
}));
jest.mock('@/presentation/features/learning/recommendation', () => ({
  LearningRecommendation: () => null,
}));

test('returning to Home refreshes counts without inserting a row above existing content', async () => {
  // This isolated Home refresh test supplies metadata storage at its boundary; update flows have App+SQLite tests.
  jest.spyOn(localApp, 'remoteUpdates').mockReturnValue(
    createUpdateChecker(
      {
        read: async () => ({ cache: null }),
        readAppPolicy: async () => null,
        commitAppPolicy: async () => {},
        commit: async () => {},
      },
      async () => {
        throw new Error('offline');
      },
    ),
  );
  const summary: TodaySummary = {
    targetLanguage: 'en',
    dueCardsCount: 2,
    activeVocabularyCount: 4,
    continueReading: null,
    recentAttempts: [],
  };
  mockToday.mockResolvedValueOnce({ kind: 'right', value: summary });
  let focus!: (value: boolean) => void;
  function Harness() {
    const [focused, setFocused] = useState(true);
    focus = setFocused;
    mockFocused = focused;
    return <HomeScreen />;
  }
  const root = await render(<Harness />);
  expect(findNative(root, 'today.due.value')[0].props.children).toBe('2');
  let resolve!: (value: unknown) => void;
  mockToday.mockImplementationOnce(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  await act(async () => focus(false));
  await act(async () => focus(true));
  expect(mockToday).toHaveBeenCalledTimes(2);
  expect(findNative(root, 'today.due.value')[0].props.children).toBe('2');
  expect(findNative(root, 'home.refreshing')).toHaveLength(0);
  await act(async () =>
    resolve({ kind: 'right', value: { ...summary, dueCardsCount: 3 } }),
  );
  expect(findNative(root, 'today.due.value')[0].props.children).toBe('3');
});
