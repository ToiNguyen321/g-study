import type { NavigationContainerRef } from '@react-navigation/native';
import { act } from 'react-test-renderer';
import { AppState, Linking } from 'react-native';

import { useStudyDeepLinkAndWidgets } from '@/presentation/navigation/use-study-deep-link';

import { render } from '../../../../test-utils/render';

const materialId = '11111111-1111-4111-8111-111111111111';
const profileId = '22222222-2222-4222-8222-222222222222';
const vocabularyId = '33333333-3333-4333-8333-333333333333';

const mockShowToast = jest.fn();
const mockPublishSnapshot = jest.fn(async () => {});
const mockReadReader = jest.fn();
const mockGetVocab = jest.fn();

let currentRoute:
  | { name: string; params?: Record<string, unknown> }
  | undefined;
let urlListener: ((event: { url: string }) => void) | null = null;
let initialUrl: string | null = null;

jest.mock('@/app/local-workspace-provider', () => ({
  useLocalWorkspace: () => ({
    profile: { id: profileId },
    languageProfile: { id: 'lp-1', explanationLanguage: 'vi' },
    settings: { uiLocale: 'vi' },
  }),
}));

jest.mock('@/presentation/components/overlay-host/hook', () => ({
  useOverlays: () => ({ showToast: mockShowToast }),
}));

jest.mock('@/di/local-app', () => ({
  localApp: {
    widgets: () => ({ publishSnapshot: mockPublishSnapshot }),
    reader: () => ({ read: mockReadReader }),
    vocabulary: () => ({ get: mockGetVocab }),
  },
}));

const mockNavigate = jest.fn();
const mockNavigationRef = {
  isReady: () => true,
  getCurrentRoute: () => currentRoute,
  navigate: mockNavigate,
} as unknown as NavigationContainerRef<ReactNavigation.RootParamList>;

function Harness({ ready = true }: { ready?: boolean }) {
  useStudyDeepLinkAndWidgets(mockNavigationRef, ready);
  return null;
}

describe('useStudyDeepLinkAndWidgets', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    currentRoute = undefined;
    urlListener = null;
    initialUrl = null;
    jest
      .spyOn(Linking, 'getInitialURL')
      .mockImplementation(async () => initialUrl);
    jest
      .spyOn(Linking, 'addEventListener')
      .mockImplementation((_type, handler) => {
        urlListener = handler as (event: { url: string }) => void;
        return { remove: jest.fn() } as never;
      });
    jest.spyOn(AppState, 'addEventListener').mockImplementation(
      () =>
        ({
          remove: jest.fn(),
        } as never),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('navigates to Reader with versionUpdatedNotice when contentVersion changed', async () => {
    mockReadReader.mockResolvedValueOnce({
      kind: 'right',
      value: { id: materialId, contentVersion: 3 },
    });
    await render(<Harness />);
    expect(mockPublishSnapshot).toHaveBeenCalledTimes(1);

    await act(async () => {
      urlListener?.({
        url: `gstudy://reader?materialId=${materialId}&contentVersion=2&profileId=${profileId}`,
      });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockNavigate).toHaveBeenCalledWith('Reader', {
      materialId,
      versionUpdatedNotice: true,
    });
  });

  it('reuses active Reader route without duplicating navigation when same material is already open', async () => {
    currentRoute = { name: 'Reader', params: { materialId } };
    mockReadReader.mockResolvedValueOnce({
      kind: 'right',
      value: { id: materialId, contentVersion: 2 },
    });
    await render(<Harness />);

    await act(async () => {
      urlListener?.({
        url: `gstudy://reader?materialId=${materialId}&contentVersion=1&profileId=${profileId}`,
      });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockShowToast).toHaveBeenCalledWith('reader.versionUpdatedNotice', {
      tone: 'info',
    });
  });

  it('falls back safely on profile mismatch, missing reader, or archived vocabulary', async () => {
    await render(<Harness />);

    // Profile mismatch -> Home + toast
    await act(async () => {
      urlListener?.({
        url: `gstudy://reader?materialId=${materialId}&profileId=99999999-9999-4999-8999-999999999999`,
      });
      await Promise.resolve();
    });
    expect(mockNavigate).toHaveBeenCalledWith('Tabs', { screen: 'Home' });
    expect(mockShowToast).toHaveBeenCalledWith('deepLink.unavailable', {
      tone: 'info',
    });

    // Missing reader -> Library + toast
    mockReadReader.mockResolvedValueOnce({
      kind: 'left',
      value: { kind: 'notFound' },
    });
    await act(async () => {
      urlListener?.({ url: `gstudy://reader?materialId=${materialId}` });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockNavigate).toHaveBeenCalledWith('Tabs', { screen: 'Library' });

    // Archived vocabulary -> Vocabulary tab + toast
    mockGetVocab.mockResolvedValueOnce({
      kind: 'right',
      value: { id: vocabularyId, archived: true },
    });
    await act(async () => {
      urlListener?.({
        url: `gstudy://vocabulary?vocabularyId=${vocabularyId}`,
      });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockNavigate).toHaveBeenCalledWith('Tabs', {
      screen: 'Vocabulary',
    });
  });
});
