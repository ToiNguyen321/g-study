import { act } from 'react-test-renderer';

import type { MaterialAudioProgress } from '@/domain/use-cases/audio/play-material';
import { ReaderArticleAudio } from '@/presentation/screens/reader/components/article-audio';
import { ReaderAudioOptions } from '@/presentation/screens/reader/components/audio-options';
import { SentenceText } from '@/presentation/screens/reader/components/sentence-text';

import { findNative, press, render } from '../../../../../test-utils/render';

const mockPlayMaterial = jest.fn();
const mockOfflineTts = { settingsFor: jest.fn(), readSentence: jest.fn() };

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@/app/local-workspace-provider', () => ({
  useLocalWorkspace: () => ({
    profile: { id: 'owner' },
    languageProfile: { id: 'language', locale: 'en-US' },
  }),
}));
jest.mock('@/di/sample-audio', () => ({
  composeSampleAudio: () => ({ audio: {}, player: { stop: async () => {} } }),
}));
jest.mock('@/di/local-app', () => ({ localApp: {} }));
jest.mock('@/presentation/hooks/use-offline-tts', () => ({
  useOfflineTts: () => mockOfflineTts,
}));
jest.mock('@/presentation/components/overlay-host/hook', () => ({
  useOverlays: () => ({ showPopup: jest.fn() }),
}));
jest.mock('@/domain/use-cases/audio/play-material', () => ({
  playMaterial: (options: unknown) => mockPlayMaterial(options),
}));

test('Reader keeps the same timeline and position while loading the next section', async () => {
  const document = {
    id: 'lesson',
    contentVersion: 1,
    segments: [
      { id: 'first', text: 'First sentence.' },
      { id: 'second', text: 'Second sentence.' },
    ],
  };
  const onPlaybackSegment = jest.fn();
  let report!: (progress: MaterialAudioProgress) => void;
  let finish!: () => void;
  mockPlayMaterial.mockImplementation(({ onProgress }) => {
    report = onProgress;
    return new Promise(resolve => {
      finish = () =>
        resolve({ kind: 'right', value: { played: 2, skipped: 0 } });
    });
  });
  const root = await render(
    <ReaderArticleAudio
      document={document}
      provider="gemini"
      onPlaybackSegment={onPlaybackSegment}
    />,
  );
  await press(findNative(root, 'reader.audio.material.loop')[0]);
  expect(
    findNative(root, 'reader.audio.material.loop')[0].props.accessibilityState
      .selected,
  ).toBe(true);

  await press(findNative(root, 'reader.audio.material.generate')[0]);
  const callArgs = mockPlayMaterial.mock.calls[0][0] as {
    loop?: () => boolean;
  };
  expect(callArgs.loop?.()).toBe(true);

  const update = (index: number, preparing: boolean) => {
    const segment = document.segments[index];
    return act(async () => {
      report({
        index,
        total: 2,
        source: {
          materialId: document.id,
          contentVersion: document.contentVersion,
          segmentId: segment.id,
          text: segment.text,
        },
        preparing,
        ...(!preparing && { positionMs: 1000, durationMs: 2000 }),
      });
    });
  };
  await update(0, false);
  const testID = 'reader.audio.material.timeline';
  const [timeline] = findNative(root, testID);
  expect(timeline.props.accessibilityValue.now).toBe(1000);

  await update(1, true);
  const [loadingTimeline] = findNative(root, testID);
  expect(loadingTimeline).toBe(timeline);
  expect(loadingTimeline.props.accessibilityState.disabled).toBe(true);
  expect(loadingTimeline.props.accessibilityValue.now).toBe(1000);
  expect(onPlaybackSegment.mock.calls).toEqual([['first']]);

  await update(1, false);
  const [nextTimeline] = findNative(root, testID);
  expect(nextTimeline).toBe(timeline);
  expect(nextTimeline.props.accessibilityState.disabled).toBe(false);
  expect(onPlaybackSegment.mock.calls).toEqual([['first'], ['second']]);
  expect(findNative(root, 'reader.audio.material.section')).toHaveLength(0);

  await act(async () => finish());
});

test('Reader suggests KittenTTS for an existing local clip and allows a different source', async () => {
  const source = {
    materialId: 'lesson',
    contentVersion: 1,
    segmentId: 'sentence',
    text: 'Saved audio.',
  };
  const config = { model: 'NanoInt8', voice: 'Jasper' };
  mockOfflineTts.settingsFor.mockResolvedValue({
    kind: 'right',
    value: config,
  });
  mockOfflineTts.readSentence.mockResolvedValue({
    kind: 'right',
    value: { fileId: 'saved.wav' },
  });
  const onSentence = jest.fn();
  const onArticle = jest.fn();
  const root = await render(
    <ReaderAudioOptions
      source={source}
      onSentence={onSentence}
      onArticle={onArticle}
    />,
  );
  expect(mockOfflineTts.readSentence).toHaveBeenCalledWith(source, config);
  await press(findNative(root, 'reader.audio.material.open')[0]);
  expect(onArticle).toHaveBeenCalledWith('kitten');
  await press(findNative(root, 'reader.audio.provider.gemini')[0]);
  await press(findNative(root, 'reader.audio.sentence.open')[0]);
  expect(onSentence).toHaveBeenCalledWith('gemini');
});

test('Reader displays a linked word meaning above its saved occurrence', async () => {
  const root = await render(
    <SentenceText
      text="A cat and a cat."
      fontSize={18}
      lineSpacing="standard"
      annotations={[]}
      marks={[
        { start: 12, end: 15, text: 'cat', status: 'new', meaning: 'Con mèo' },
      ]}
    />,
  );
  expect(findNative(root, 'reader.annotation.inline.2')).toHaveLength(0);
  expect(
    findNative(root, 'reader.annotation.inline.12')[0].props.children,
  ).toBe('Con mèo');
});
