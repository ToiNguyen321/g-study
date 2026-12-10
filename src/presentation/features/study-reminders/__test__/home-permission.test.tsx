import { act, create } from 'react-test-renderer';
import { AppState } from 'react-native';
import type { AppStateStatus } from 'react-native';
import {
  ReminderNavigationReady,
  useHomeReminderPermission,
} from '../use-home-permission';
import { OverlayBlockingContext } from '@/presentation/components/overlay-host/hook';
import { createStudyReminders } from '@/domain/reminders/service';
import type {
  ReminderAdapter,
  ReminderSnapshot,
} from '@/domain/reminders/reminders';
let mockFocused = true,
  mockOnboarded = true;
const mockTransitions = new Map<string, () => void>();
const mockNavigation = {
  isFocused: () => mockFocused,
  getParent: () => ({
    addListener: (event: string, fn: () => void) => {
      mockTransitions.set(event, fn);
      return () => {
        mockTransitions.delete(event);
      };
    },
  }),
};
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
  useNavigation: () => mockNavigation,
}));
jest.mock('@/app/local-workspace-provider', () => ({
  useLocalWorkspace: () => ({
    profile: { id: 'o' },
    languageProfile: { id: 'p' },
    settings: { uiLocale: 'vi', onboardingCompleted: mockOnboarded },
  }),
}));
let mockState: ReminderSnapshot;
const mockRequest = jest.fn(async (eligible = () => true) => {
  if (eligible())
    mockState = {
      ...mockState,
      permission: 'granted',
      hasAutoRequestedStudyNotificationPermission: true,
    };
  return mockState.permission;
});
const adapter: ReminderAdapter = {
  read: async () => mockState,
  requestPermission: mockRequest,
  configure: async preferences => (mockState = { ...mockState, preferences }),
  takeTap: async () => null,
  openSettings: async () => {},
};
let mockService: ReturnType<typeof createStudyReminders>;
jest.mock('@/di/study-reminders', () => ({
  get studyReminders() {
    return mockService;
  },
}));
function Harness({
  ready = true,
  loaded = true,
  blocked = false,
}: {
  ready?: boolean;
  loaded?: boolean;
  blocked?: boolean;
}) {
  return (
    <ReminderNavigationReady.Provider value={ready}>
      <OverlayBlockingContext.Provider value={blocked}>
        <Permission loaded={loaded} />
      </OverlayBlockingContext.Provider>
    </ReminderNavigationReady.Provider>
  );
}
function Permission({ loaded }: { loaded: boolean }) {
  useHomeReminderPermission(loaded);
  return null;
}
let renderer: ReturnType<typeof create>,
  phaseListener: (phase: AppStateStatus) => void;
let frames: Map<number, (time: number) => void>, nextId: number;
beforeEach(() => {
  mockFocused = true;
  mockOnboarded = true;
  mockTransitions.clear();
  mockRequest.mockClear();
  mockState = {
    preferences: null,
    permission: 'notDetermined',
    scheduledIds: [],
    pendingError: false,
  };
  mockService = createStudyReminders(adapter);
  frames = new Map();
  nextId = 0;
  jest.spyOn(global, 'requestAnimationFrame').mockImplementation(fn => {
    frames.set(++nextId, fn);
    return nextId;
  });
  jest.spyOn(global, 'cancelAnimationFrame').mockImplementation(id => {
    if (typeof id === 'number') frames.delete(id);
  });
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_event, listener) => {
      phaseListener = listener;
      return { remove: jest.fn() };
    });
  jest.replaceProperty(AppState, 'currentState', 'active');
});
afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  jest.restoreAllMocks();
});
async function mount(props: Parameters<typeof Harness>[0] = {}) {
  await act(async () => {
    renderer = create(<Harness {...props} />);
  });
}
async function visible() {
  for (let i = 0; i < 2; i++)
    await act(async () => {
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach(fn => fn(i * 16));
    });
}
it.each([{ ready: false }, { loaded: false }, { blocked: true }])(
  'postpones permission with navigation/setup/overlay guard %j',
  async props => {
    await mount(props);
    await visible();
    expect(mockRequest).not.toHaveBeenCalled();
    await act(async () => renderer.update(<Harness />));
    await visible();
    expect(mockRequest).toHaveBeenCalledTimes(1);
  },
);
it('does not interpret a mounted but unfocused Home/deep-link destination as permission readiness', async () => {
  mockFocused = false;
  await mount();
  await visible();
  expect(mockRequest).not.toHaveBeenCalled();
  mockFocused = true;
  await act(async () => renderer.update(<Harness />));
  await visible();
  expect(mockRequest).toHaveBeenCalledTimes(1);
});
it('waits for onboarding, transitions and actual foreground visibility; repeated focus never prompts twice', async () => {
  mockOnboarded = false;
  await mount();
  await visible();
  expect(mockRequest).not.toHaveBeenCalled();
  mockOnboarded = true;
  await act(async () => {
    mockTransitions.get('transitionStart')?.();
    renderer.update(<Harness />);
  });
  await visible();
  expect(mockRequest).not.toHaveBeenCalled();
  await act(async () => {
    mockTransitions.get('transitionEnd')?.();
    phaseListener('background');
  });
  await visible();
  expect(mockRequest).not.toHaveBeenCalled();
  await act(async () => phaseListener('active'));
  await visible();
  expect(mockRequest).toHaveBeenCalledTimes(1);
  mockFocused = false;
  await act(async () => renderer.update(<Harness />));
  mockFocused = true;
  await act(async () => renderer.update(<Harness />));
  await visible();
  expect(mockRequest).toHaveBeenCalledTimes(1);
});
it('cancels pending visibility frames when Home loses focus before becoming ready', async () => {
  await mount();
  mockFocused = false;
  await act(async () => renderer.update(<Harness />));
  await visible();
  expect(mockRequest).not.toHaveBeenCalled();
});
