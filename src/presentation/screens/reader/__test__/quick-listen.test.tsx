/// <reference types="node" />

import { createHash as mockCreateHash } from 'node:crypto';
import { AppState, FlatList, TextInput } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { act } from 'react-test-renderer';

import type { PlayerSnapshot } from '@/domain/entities/audio/sample-audio';
import { translate } from '@/locales/i18n';

import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findByRole,
  findNative,
  press,
  render,
} from '../../../../../test-utils/render';
import { wavFixture } from '../../../../../test-utils/wav-fixture';

const mockConnection = openTestDatabase();
const mockRequest = jest.fn();
const mockStop = jest.fn(async (_session: string) => {});
let mockNextFile = 1;
let mockPlayer: PlayerSnapshot;

jest.mock('@/app/feature-flags', () => ({ isGeminiAvailable: () => true }));

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyGemini', () => ({
  configurationId: async () => 'fixture-key-id',
  request: (...args: unknown[]) => mockRequest(...args),
  cancel: jest.fn(),
  digest: async (text: string) =>
    mockCreateHash('sha256').update(text).digest('hex'),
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
  load: async () => {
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
    mockRequest.mockResolvedValue(
      JSON.stringify({
        status: 200,
        body: JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'audio/wav',
                      data: Buffer.from(wavFixture()).toString('base64'),
                    },
                  },
                ],
              },
            },
          ],
        }),
      }),
    );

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

    // First tap when uncached: skips options popup, opens player without auto-generating.
    await press(findNative(root, 'reader.audio.quick')[0]);
    expect(findNative(root, 'sampleAudio.root')).toHaveLength(1);
    expect(findNative(root, 'sampleAudio.generate')).toHaveLength(0);
    expect(findNative(root, 'reader.audio.provider.setup')).toHaveLength(1);
    expect(mockRequest).not.toHaveBeenCalled();
    await press(findNative(root, 'reader.audio.open')[0]);
    await press(findNative(root, 'reader.audio.provider.gemini')[0]);
    await press(findNative(root, 'reader.audio.sentence.open')[0]);

    // Generate audio, then close player.
    await press(findNative(root, 'sampleAudio.generate')[0]);
    expect(mockRequest).toHaveBeenCalledTimes(1);
    await press(findNative(root, 'sampleAudio.close')[0]);
    expect(findNative(root, 'sampleAudio.root')).toHaveLength(0);

    // Tap quick listen again when cached: opens player and auto-plays immediately in 1 tap.
    await press(findNative(root, 'reader.audio.quick')[0]);
    expect(findNative(root, 'sampleAudio.root')).toHaveLength(1);
    expect(mockPlayer.playing).toBe(true);
    expect(mockRequest).toHaveBeenCalledTimes(1);

    // Tapping quick listen again closes the sentence player and stops playback.
    await press(findNative(root, 'reader.audio.quick')[0]);
    expect(findNative(root, 'sampleAudio.root')).toHaveLength(0);
    expect(mockStop).toHaveBeenCalled();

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
      await press(findNative(root, 'reader.audio.material.generate')[0]);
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

      // Selecting a provider in "Choose how to listen" and dismissing with X applies it immediately.
      await press(findNative(root, 'reader.audio.open')[0]);
      await press(findNative(root, 'reader.audio.provider.kitten')[0]);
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
