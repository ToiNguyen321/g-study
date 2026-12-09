/// <reference types="node" />

import { createHash as mockCreateHash } from 'node:crypto';
import type { AppStateStatus } from 'react-native';
import { AppState, FlatList, ScrollView, TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import type {
  AudioResult,
  PlayerSnapshot,
} from '@/domain/entities/audio/sample-audio';
import { translate } from '@/locales/i18n';

import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findByRole,
  findNative,
  press,
  render,
} from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
let mockCached = false;
const mockGenerate = jest.fn(
  async (): Promise<AudioResult<typeof mockClip>> => {
    mockCached = true;
    return { kind: 'right', value: mockClip };
  },
);
const mockClip = {
  fileId: '00000000-0000-4000-8000-000000000001',
  checksum: 'a'.repeat(64),
  byteLength: 48044,
  durationMs: 1000,
};
const mockConfig = { model: 'Mini', voice: 'Bella' };
const mockTts = {
  settingsFor: async () => ({ kind: 'right', value: mockConfig }),
  readSentence: async () => ({
    kind: 'right',
    value: mockCached ? mockClip : null,
  }),
};
jest.mock('@/di/sample-audio', () => ({
  composeSampleAudio: () => ({
    player: jest.requireActual('@/di/local-app').localApp.offlinePlayer,
    offlineSettings: mockTts.settingsFor,
    readSelected: mockTts.readSentence,
    generateSelected: () => mockGenerate(),
  }),
}));
jest.mock('@/presentation/hooks/use-offline-tts', () => ({
  useOfflineTts: () => mockTts,
}));
const mockStop = jest.fn(async (_session: string) => {
  if (mockPlayer && _session === mockPlayerSession) mockPlayer.playing = false;
});
let mockNextFile = 1;
let mockPlayer: PlayerSnapshot;
let mockPlayerSession: string;

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyMedia', () => ({
  put: async (base64: string) =>
    JSON.stringify({
      fileId: `00000000-0000-4000-8000-${String(mockNextFile++).padStart(
        12,
        '0',
      )}`,
      checksum: mockCreateHash('sha256')
        .update(Buffer.from(base64, 'base64'))
        .digest('hex'),
    }),
  matches: async () => true,
  remove: async () => {},
  stop: (session: string) => mockStop(session),
  load: async (session: string) => {
    mockPlayerSession = session;
    mockPlayer = {
      durationMs: 1000,
      positionMs: 0,
      playing: false,
      speed: 1,
      looping: false,
    };
    return JSON.stringify(mockPlayer);
  },
  control: async (_session: string, action: string, value: number) => {
    if (action === 'play') mockPlayer.playing = true;
    if (action === 'pause') mockPlayer.playing = false;
    if (action === 'seek')
      mockPlayer.positionMs = Math.min(value, mockPlayer.durationMs);
    if (action === 'speed') mockPlayer.speed = value;
    if (action === 'loop') mockPlayer.looping = value === 1;
    return JSON.stringify(mockPlayer);
  },
}));

afterAll(() => mockConnection.close());
afterEach(() => jest.restoreAllMocks());

describe('[Reader] One-tap sentence audio playback', () => {
  it('opens cached sentence audio and retains the playing article on iOS background/return', async () => {
    const subscriptions = jest.spyOn(AppState, 'addEventListener');
    const root = await render(<App />);
    const skip = findNative(root, 'onboarding.skip')[0];
    if (skip) await press(skip);
    const enter = async (testID: string, value: string) => {
      const input = root
        .findAllByType(TextInput)
        .find(node => node.props.testID === testID);
      expect(input).toBeDefined();
      await act(async () => input?.props.onChangeText(value));
    };

    const library = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('library.title'),
    )!;
    await press(library);
    await press(findNative(root, 'library.button.add')[0]);
    await enter('library.editor.input.title', 'Quick listen');
    await enter('library.editor.input.source', 'Hello world. Next sentence.');
    await press(findNative(root, 'library.editor.save')[0]);
    await press(findNative(root, 'library.preview.read')[0]);

    // Explicit speaker tap generates a missing clip and immediately plays without player/options UI.
    await press(findNative(root, 'reader.audio.quick')[0]);
    expect(findNative(root, 'sampleAudio.root')).toHaveLength(0);
    expect(findNative(root, 'reader.audio.open')).toHaveLength(0);
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(mockPlayer.playing).toBe(true);
    await press(findNative(root, 'reader.audio.quick')[0]);
    expect(mockStop).toHaveBeenCalled();
    // Cached replay requires one tap and does not synthesize a second time.
    await press(findNative(root, 'reader.audio.quick')[0]);
    expect(mockPlayer.playing).toBe(true);
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(findNative(root, 'sampleAudio.root')).toHaveLength(0);
    await press(findNative(root, 'reader.audio.quick')[0]);

    // A late synthesis result cannot play after the selected sentence has changed.
    mockCached = false;
    let complete!: (value: { kind: 'right'; value: typeof mockClip }) => void;
    mockGenerate.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          complete = resolve;
        }),
    );
    await press(findNative(root, 'reader.audio.quick')[0]);
    expect(
      findNative(root, 'reader.audio.quick')[0].props.accessibilityState.busy,
    ).toBe(true);
    await press(findNative(root, 'reader.next')[0]);
    await act(async () => complete({ kind: 'right', value: mockClip }));
    expect(mockPlayer.playing).toBe(false);
    expect(findNative(root, 'sampleAudio.root')).toHaveLength(0);
    expect(
      findNative(root, 'reader.audio.quick')[0].props.accessibilityState.busy,
    ).toBe(false);

    await press(findNative(root, 'reader.previous')[0]);
    expect(mockPlayer.playing).toBe(false);
    // A synthesis failure clears the loading state; the next speaker tap can retry immediately.
    mockGenerate.mockResolvedValueOnce({
      kind: 'left',
      error: { code: 'offlineBusy' },
    });
    await press(findNative(root, 'reader.audio.quick')[0]);
    expect(
      findNative(root, 'reader.audio.quick')[0].props.accessibilityState.busy,
    ).toBe(false);
    expect(mockPlayer.playing).toBe(false);
    await press(findNative(root, 'reader.audio.quick')[0]);
    expect(mockPlayer.playing).toBe(true);
    await press(findNative(root, 'reader.audio.quick')[0]);

    // Restore the cached clip fixture for the independent full-article regression below.
    mockCached = true;

    // Header button toggles full-article audio directly without digging into sentence tools.
    await press(findNative(root, 'reader.audio.article')[0]);
    expect(findNative(root, 'reader.audio.material.dock')).toHaveLength(1);
    await press(findNative(root, 'reader.audio.article')[0]);
    expect(findNative(root, 'reader.audio.material.dock')).toHaveLength(0);

    // Article tools menu also exposes full-article audio directly.
    await press(findNative(root, 'reader.controls.toggle')[0]);
    await press(findNative(root, 'reader.audio.article.menu')[0]);
    expect(findNative(root, 'reader.audio.material.dock')).toHaveLength(1);

    // Selecting sentence 2 during playback triggers auto-scroll to index 1.
    const scrollSpy = jest
      .spyOn(FlatList.prototype, 'scrollToIndex')
      .mockImplementation(() => {});
    try {
      await press(findNative(root, 'reader.audio.material.jump')[0]);
      await act(async () => {
        const input = root
          .findAllByType(TextInput)
          .find(
            node =>
              node.props.testID === 'reader.audio.material.sentence.input',
          );
        input?.props.onChangeText('2');
      });
      await press(findNative(root, 'reader.audio.material.sentence.submit')[0]);
      await act(
        async () =>
          new Promise<void>(resolve =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      expect(scrollSpy).toHaveBeenCalledWith(
        expect.objectContaining({ index: 1, animated: true }),
      );

      const articleStop = 'reader.audio.material.stop';
      expect(findNative(root, articleStop)).toHaveLength(1);
      const stopsBeforeBackground = mockStop.mock.calls.length;
      async function changeAppState(state: AppStateStatus) {
        await act(async () => {
          for (const [event, listener] of subscriptions.mock.calls) {
            if (event === 'change') listener(state);
          }
        });
      }
      await changeAppState('inactive');
      await changeAppState('background');
      await changeAppState('active');
      expect(findNative(root, articleStop)).toHaveLength(1);
      expect(mockPlayer.playing).toBe(true);
      expect(mockStop).toHaveBeenCalledTimes(stopsBeforeBackground);

      await press(findNative(root, articleStop)[0]);
      expect(mockStop).toHaveBeenLastCalledWith(
        expect.stringMatching(/^material-audio-background-/),
      );

      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 350));
      });

      // The full-article speed popup has one viewport, locked only while dragging its slider.
      await press(findNative(root, 'reader.audio.material.speed')[0]);
      const popup = findNative(root, 'app.popup.surface')[0];
      expect(popup.findAllByType(ScrollView)).toHaveLength(1);
      const slider = findNative(root, 'playbackSpeed.slider')[0];
      await act(async () => slider.props.onTouchStart());
      expect(
        findNative(root, 'playbackSpeed.scroll')[0].props.scrollEnabled,
      ).toBe(false);
      await act(async () => slider.props.onTouchCancel());
      expect(
        findNative(root, 'playbackSpeed.scroll')[0].props.scrollEnabled,
      ).toBe(true);
      await press(findNative(root, 'app.popup.dismiss')[0]);
      expect(findNative(root, 'reader.audio.material.cached')).toHaveLength(1);
      expect(findNative(root, 'reader.audio.material.generate')).toHaveLength(
        0,
      );
    } finally {
      scrollSpy.mockRestore();
    }
  });
});
