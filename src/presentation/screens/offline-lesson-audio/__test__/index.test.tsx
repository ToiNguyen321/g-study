import { act } from 'react-test-renderer';

import type { OfflineProgress } from '@/domain/entities/audio/offline-tts';
import type { MaterialAudioProgress } from '@/domain/use-cases/audio/play-material';
import { translate } from '@/locales/i18n';
import { OfflineLessonAudioScreen } from '@/presentation/screens/offline-lesson-audio';

import { findNative, press, render } from '../../../../../test-utils/render';

const longSentence =
  'A person character is reflected in the way they think, behave, communicate, and treat other people every single day.';

const mockDocument = {
  id: 'lesson-1',
  title: 'Character',
  contentVersion: 1,
  segments: [
    { id: 'seg-1', text: 'First short sentence.' },
    { id: 'seg-2', text: longSentence },
  ],
};

const mockRunOfflineTts = jest.fn();
const mockPlayMaterial = jest.fn();
const mockOverlayShowBottomSheet = jest.fn();
const mockReader = {
  read: async () => ({ kind: 'right', value: mockDocument }),
};
const mockOfflineTts = {
  settings: async () => ({
    kind: 'right',
    value: { model: 'Mini', voice: 'Bella' },
  }),
  models: async () => ({
    kind: 'right',
    value: [{ id: 'Mini', name: 'Mini', installed: true }],
  }),
  job: async () => ({ kind: 'right', value: null }),
  inspect: async () => ({ kind: 'right', value: 1 }),
  readSentence: async () => ({
    kind: 'right',
    value: {
      fileId: '00000000-0000-4000-8000-000000000001',
      checksum: 'abc',
      byteLength: 512,
      durationMs: 1200,
    },
  }),
  generateSentence: jest.fn(),
  requestStop: jest.fn(),
  cancelJob: jest.fn(),
  run: (...args: unknown[]) => mockRunOfflineTts(...args),
};

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn() }),
}));
jest.mock('@/app/local-workspace-provider', () => ({
  useLocalWorkspace: () => ({
    profile: { id: 'owner' },
    languageProfile: { id: 'lang', targetLanguage: 'en', locale: 'en-US' },
  }),
}));
jest.mock('@/di/local-app', () => ({
  localApp: {
    reader: () => mockReader,
    offlineQueue: {
      capabilities: async () => ({ backgroundQueue: false, nowPlaying: false }),
    },
    offlinePlayer: { stop: async () => {}, command: async () => {} },
  },
}));
jest.mock('@/di/sample-audio', () => ({
  composeSampleAudio: () => ({
    audio: {},
    player: { stop: async () => {} },
    queue: {
      capabilities: async () => ({ backgroundQueue: false, nowPlaying: false }),
      start: async () => ({ kind: 'left', error: { code: 'unavailable' } }),
      control: async () => ({ kind: 'left', error: { code: 'unavailable' } }),
      append: async () => ({ kind: 'left', error: { code: 'unavailable' } }),
      stop: async () => {},
    },
  }),
}));
jest.mock('@/presentation/components/overlay-host/hook', () => ({
  useOverlays: () => ({
    showPopup: jest.fn(),
    showBottomSheet: (renderContent: unknown) =>
      mockOverlayShowBottomSheet(renderContent),
  }),
}));
jest.mock('@/presentation/hooks/use-offline-clip', () => ({
  useOfflineClip: () => ({
    playback: null,
    error: null,
    play: jest.fn(),
    stop: jest.fn(),
  }),
}));
jest.mock('@/presentation/hooks/use-offline-tts', () => ({
  useOfflineTts: () => mockOfflineTts,
}));
jest.mock('@/domain/use-cases/audio/play-material', () => ({
  locateMaterialAudioPosition: jest.fn(),
  playMaterial: (options: unknown) => mockPlayMaterial(options),
}));

describe('[OfflineLessonAudio] UI stability and full sentence display', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('keeps the generating sentence row mounted without unmounting between sentences', async () => {
    let reportProgress!: (progress: OfflineProgress) => void;
    let finishGeneration!: () => void;
    mockRunOfflineTts.mockImplementation(
      (_config, _sources, onProgress: (progress: OfflineProgress) => void) => {
        reportProgress = onProgress;
        return new Promise(resolve => {
          finishGeneration = () =>
            resolve({ kind: 'right', value: 'completed' });
        });
      },
    );
    mockOverlayShowBottomSheet.mockImplementation(renderContent => {
      // Trigger generate confirmation immediately when opening the sheet.
      const tree = renderContent({ dismiss: jest.fn() });
      const buttons = tree.props.children.filter(
        (child: { props?: { t18n?: string } }) =>
          child?.props?.t18n === 'offlineTts.generate',
      );
      buttons[0]?.props.onPress();
    });

    const root = await render(
      <OfflineLessonAudioScreen
        route={{ params: { materialId: 'lesson-1' } } as never}
      />,
    );

    const generateButton = root.findAll(
      node =>
        typeof node.type !== 'string' &&
        node.props?.t18n === 'offlineTts.generate',
    )[0];
    await act(async () => generateButton.props.onPress());

    const [statusNode] = findNative(root, 'offlineTts.generatingSentence');
    expect(statusNode.props.children).toBe(translate('offlineTts.checking'));

    const job = {
      id: 'job-1',
      materialId: 'lesson-1',
      contentVersion: 1,
      config: { model: 'Mini' as const, voice: 'Bella' as const },
      state: 'running' as const,
    };

    await act(async () => {
      reportProgress({ job, total: 2, ready: 1, currentIndex: 1 });
    });
    expect(findNative(root, 'offlineTts.generatingSentence')).toEqual([
      statusNode,
    ]);
    expect(statusNode.props.children).toBe(
      `${translate('offlineTts.generatingSentence')} 2`,
    );

    await act(async () => finishGeneration());
    expect(findNative(root, 'offlineTts.generatingSentence')).toHaveLength(0);
  });

  it('displays full long sentences without numberOfLines truncation during offline playback', async () => {
    let reportPlayback!: (progress: MaterialAudioProgress) => void;
    let finishPlayback!: () => void;
    mockPlayMaterial.mockImplementation(({ onProgress }) => {
      reportPlayback = onProgress;
      return new Promise(resolve => {
        finishPlayback = () =>
          resolve({ kind: 'right', value: { played: 2, skipped: 0 } });
      });
    });

    const root = await render(
      <OfflineLessonAudioScreen
        route={{ params: { materialId: 'lesson-1' } } as never}
      />,
    );

    await press(findNative(root, 'reader.audio.material.cached')[0]);
    await act(async () => {
      reportPlayback({
        index: 1,
        total: 2,
        source: {
          materialId: 'lesson-1',
          contentVersion: 1,
          segmentId: 'seg-2',
          text: longSentence,
        },
        preparing: false,
        positionMs: 300,
        durationMs: 1200,
      });
    });

    const [sentenceNode] = findNative(root, 'offlineTts.playback.sentence');
    expect(sentenceNode.props.children).toBe(longSentence);
    expect(sentenceNode.props.numberOfLines).toBeUndefined();

    await act(async () => finishPlayback());
  });
});
