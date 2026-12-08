import { useState } from 'react';
import { act } from 'react-test-renderer';

import type { TodaySummary } from '@/domain/entities/dashboard/dashboard';
import { HomeScreen } from '../index';
import { findNative, render } from '../../../../../test-utils/render';

let mockFocused = true;
const mockToday = jest.fn();
const mockDashboard = { today: mockToday };
const mockLibrary = {};
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
  useNavigation: () => ({ navigate: jest.fn() }),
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
  }),
}));
jest.mock('@/presentation/components/material-editor/overlay', () => ({
  useMaterialEditorOverlay: () => jest.fn(),
}));
jest.mock('@/presentation/features/analytics/goal-card', () => ({
  StudyGoalCard: () => null,
}));
jest.mock('@/presentation/features/learning/recommendation', () => ({
  LearningRecommendation: () => null,
}));

test('returning to Home refreshes counts without inserting a row above existing content', async () => {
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
