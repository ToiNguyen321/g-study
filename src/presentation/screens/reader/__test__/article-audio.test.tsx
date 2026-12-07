import { useState } from 'react';
import { AppState } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { act } from 'react-test-renderer';

import type { MaterialQueueSnapshot } from '@/domain/services/audio-ports';
import type { MaterialAudioProgress } from '@/domain/use-cases/audio/play-material';
import { translate } from '@/locales/i18n';
import { ReaderArticleAudio } from '@/presentation/screens/reader/components/article-audio';
import { ReaderAudioOptions } from '@/presentation/screens/reader/components/audio-options';
import { SentenceText } from '@/presentation/screens/reader/components/sentence-text';

import { findNative, press, render } from '../../../../../test-utils/render';

const mockPlayMaterial = jest.fn();
const mockOfflineTts = { settingsFor: jest.fn(), readSentence: jest.fn() };
const mockQueueCapabilities = jest.fn(async () => ({
  backgroundQueue: false,
  nowPlaying: false,
}));
const mockQueueStart = jest.fn();
const mockQueueControl = jest.fn();
const mockQueueAppend = jest.fn();
const mockQueueStop = jest.fn<Promise<void>, [string]>(async () => {});
const mockAlignReference = jest.fn();
const mockReadGemini = jest.fn();

beforeEach(() => {
  (AppState.addEventListener as jest.Mock).mockImplementation(() => ({
    remove: jest.fn(),
  }));
});

jest.mock('@/app/feature-flags', () => ({ isGeminiAvailable: () => true }));

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@/app/local-workspace-provider', () => ({
  useLocalWorkspace: () => ({
    profile: { id: 'owner' },
    languageProfile: { id: 'language', locale: 'en-US' },
  }),
}));
jest.mock('@/di/sample-audio', () => ({
  composeSampleAudio: () => ({
    audio: { read: (...args: unknown[]) => mockReadGemini(...args) },
    alignReferenceAudio: (...args: unknown[]) => mockAlignReference(...args),
    player: { stop: async () => {} },
    queue: {
      capabilities: () => mockQueueCapabilities(),
      start: (session: string, input: unknown) =>
        mockQueueStart(session, input),
      control: (session: string, cmd: string, val?: number) =>
        mockQueueControl(session, cmd, val),
      append: (session: string, items: unknown) =>
        mockQueueAppend(session, items),
      stop: (session: string) => mockQueueStop(session),
    },
  }),
}));

test('Gemini paragraph becomes sentence items over one WAV and follows native item selection without resynthesis', async () => {
  jest.useFakeTimers();
  const subscriptions = AppState.addEventListener as jest.Mock;
  let root: Awaited<ReturnType<typeof render>> | undefined;
  try {
    mockQueueCapabilities.mockResolvedValueOnce({
      backgroundQueue: true,
      nowPlaying: true,
    });
    const asset = {
      fileId: '00000000-0000-4000-8000-000000000001',
      checksum: 'a'.repeat(64),
      byteLength: 1200,
      durationMs: 3000,
    };
    mockReadGemini.mockResolvedValue({ kind: 'right', value: asset });
    mockAlignReference.mockResolvedValue([
      { text: 'first', startMs: 0, endMs: 400 },
      { text: 'sentence', startMs: 400, endMs: 900 },
      { text: 'second', startMs: 1500, endMs: 1900 },
      { text: 'sentence', startMs: 1900, endMs: 2500 },
    ]);
    let snap: MaterialQueueSnapshot = {
      state: 'playing',
      itemIndex: 0,
      itemPositionMs: 100,
      timelinePositionMs: 100,
      totalDurationMs: 3000,
      speed: 1,
      repeatAll: false,
      sequence: 1,
    };
    mockQueueStart.mockResolvedValueOnce({ kind: 'right', value: snap });
    mockQueueControl.mockImplementation(async () => ({
      kind: 'right',
      value: snap,
    }));
    const onPlaybackSegment = jest.fn();
    root = await render(
      <ReaderArticleAudio
        document={{
          id: 'lesson',
          contentVersion: 1,
          segments: [
            { id: 'one', text: 'First sentence.' },
            { id: 'two', text: 'Second sentence.' },
          ],
        }}
        provider="gemini"
        selectedSegmentId="two"
        onPlaybackSegment={onPlaybackSegment}
      />,
    );
    await act(async () => {
      for (const [event, listener] of subscriptions.mock.calls)
        if (event === 'change') listener('active');
    });
    await press(findNative(root, 'reader.audio.material.cached')[0]);
    expect(mockQueueStart.mock.calls.at(-1)?.[1].items).toEqual([
      {
        fileId: asset.fileId,
        durationMs: 1200,
        label: expect.any(String),
        startMs: 0,
        endMs: 1200,
      },
      {
        fileId: asset.fileId,
        durationMs: 1800,
        label: expect.any(String),
        startMs: 1200,
        endMs: 3000,
      },
    ]);
    expect(onPlaybackSegment).toHaveBeenLastCalledWith('one');
    expect(mockAlignReference).toHaveBeenCalledTimes(1);
    snap = {
      ...snap,
      itemIndex: 1,
      itemPositionMs: 500,
      timelinePositionMs: 1700,
      sequence: 2,
    };
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(onPlaybackSegment).toHaveBeenLastCalledWith('two');
    expect(
      findNative(root, 'reader.audio.material.progress')[0].props.children,
    ).toBe(`${translate('reader.sentence')} 2/2`);
    // A native seek uses the same WAV/time axis; projection must move backwards too.
    snap = {
      ...snap,
      itemIndex: 0,
      itemPositionMs: 200,
      timelinePositionMs: 200,
      sequence: 3,
      speed: 1.5,
    };
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(onPlaybackSegment).toHaveBeenLastCalledWith('one');
    expect(mockQueueStart).toHaveBeenCalledTimes(1);
    expect(
      mockQueueControl.mock.calls.filter(
        ([, command]) => command === 'seek' || command === 'speed',
      ),
    ).toHaveLength(0);
    snap = {
      ...snap,
      itemIndex: 1,
      itemPositionMs: 0,
      timelinePositionMs: 1200,
      sequence: 4,
    };
    await press(findNative(root, 'reader.audio.material.jumpCurrent')[0]);
    expect(mockQueueControl).toHaveBeenCalledWith(
      expect.any(String),
      'seekItem',
      1,
    );
    expect(mockQueueStart).toHaveBeenCalledTimes(1);
    expect(mockAlignReference).toHaveBeenCalledTimes(1);
    await press(findNative(root, 'reader.audio.material.stop')[0]);
  } finally {
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    subscriptions.mockClear();
    jest.useRealTimers();
    mockQueueStart.mockClear();
    mockQueueControl.mockClear();
    mockQueueAppend.mockClear();
    mockQueueStop.mockClear();
  }
});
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

test('Reader keeps the same status row and timeline while preparing and playing consecutive sections', async () => {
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
  const [phase] = findNative(root, 'reader.audio.material.phase');
  const [position] = findNative(root, 'reader.audio.material.progress');
  expect(phase.props.children).toBe(
    translate('reader.audio.material.preparingPart'),
  );
  expect(position.props.children).toBe(`${translate('reader.sentence')} 1/2`);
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
  expect(phase.props.children).toBe(
    translate('reader.audio.material.playingPart'),
  );
  const testID = 'reader.audio.material.timeline';
  const [timeline] = findNative(root, testID);
  expect(timeline.props.accessibilityValue.now).toBe(1000);

  await update(1, true);
  expect(findNative(root, 'reader.audio.material.phase')).toEqual([phase]);
  expect(findNative(root, 'reader.audio.material.progress')).toEqual([
    position,
  ]);
  expect(phase.props.children).toBe(
    translate('reader.audio.material.preparingPart'),
  );
  expect(position.props.children).toBe(`${translate('reader.sentence')} 2/2`);
  const [loadingTimeline] = findNative(root, testID);
  expect(loadingTimeline).toBe(timeline);
  expect(loadingTimeline.props.accessibilityState.disabled).toBe(true);
  expect(loadingTimeline.props.accessibilityValue.now).toBe(1000);
  expect(onPlaybackSegment.mock.calls).toEqual([['first']]);

  await update(1, false);
  expect(findNative(root, 'reader.audio.material.phase')).toEqual([phase]);
  expect(phase.props.children).toBe(
    translate('reader.audio.material.playingPart'),
  );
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
  const onSelectProvider = jest.fn();
  const onSentence = jest.fn();
  const onArticle = jest.fn();
  const root = await render(
    <ReaderAudioOptions
      source={source}
      onSelectProvider={onSelectProvider}
      onSentence={onSentence}
      onArticle={onArticle}
    />,
  );
  expect(
    findNative(root, 'reader.audio.provider.kitten')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  await press(findNative(root, 'reader.audio.material.open')[0]);
  expect(onArticle).toHaveBeenCalledWith('kitten');
  await press(findNative(root, 'reader.audio.provider.gemini')[0]);
  expect(onSelectProvider).toHaveBeenCalledWith('gemini');
  await press(findNative(root, 'reader.audio.sentence.open')[0]);
  expect(onSentence).toHaveBeenCalledWith('gemini');
});

test('MaterialAudio renders full long sentences below controls without line truncation', async () => {
  const longText =
    'A person character is reflected in the way they think, behave, communicate, and treat other people in every daily situation.';
  const document = {
    id: 'lesson',
    contentVersion: 1,
    segments: [{ id: 'first', text: longText }],
  };
  let report!: (progress: MaterialAudioProgress) => void;
  let finish!: () => void;
  mockPlayMaterial.mockImplementation(({ onProgress }) => {
    report = onProgress;
    return new Promise(resolve => {
      finish = () =>
        resolve({ kind: 'right', value: { played: 1, skipped: 0 } });
    });
  });
  const root = await render(
    <ReaderArticleAudio document={document} provider="gemini" />,
  );
  await press(findNative(root, 'reader.audio.material.generate')[0]);
  await act(async () => {
    report({
      index: 0,
      total: 1,
      source: {
        materialId: document.id,
        contentVersion: document.contentVersion,
        segmentId: 'first',
        text: longText,
      },
      preparing: false,
      positionMs: 500,
      durationMs: 2000,
    });
  });
  expect(findNative(root, 'reader.audio.material.section')).toHaveLength(0);
  await act(async () => finish());
});

test('ReaderArticleAudio uses native iOS queue when available and syncs item changes on foreground return', async () => {
  const subscriptions = jest.spyOn(AppState, 'addEventListener');
  try {
    mockQueueCapabilities.mockResolvedValueOnce({
      backgroundQueue: true,
      nowPlaying: true,
    });
    const config = { model: 'Mini' as const, voice: 'Bella' as const };
    mockOfflineTts.settingsFor.mockResolvedValue({
      kind: 'right',
      value: config,
    });
    mockOfflineTts.readSentence.mockImplementation(async source => ({
      kind: 'right',
      value: {
        fileId: `00000000-0000-4000-8000-${source.segmentId.padStart(12, '0')}`,
        checksum: 'abc',
        byteLength: 512,
        durationMs: 1000,
      },
    }));

    let snap: MaterialQueueSnapshot = {
      state: 'playing',
      itemIndex: 0,
      itemPositionMs: 100,
      timelinePositionMs: 100,
      totalDurationMs: 2000,
      speed: 1,
      repeatAll: false,
      sequence: 1,
    };
    mockQueueStart.mockResolvedValueOnce({ kind: 'right', value: snap });
    mockQueueControl.mockImplementation(async () => ({
      kind: 'right',
      value: snap,
    }));

    const document = {
      id: 'lesson',
      contentVersion: 1,
      segments: [
        { id: '1', text: 'First sentence.' },
        { id: '2', text: 'Second sentence.' },
      ],
    };
    const onPlaybackSegment = jest.fn();
    function ProgressSavingReader() {
      const [currentSegmentId, setCurrentSegmentId] = useState('1');
      const documentWithProgress = { ...document, currentSegmentId };
      return (
        <ReaderArticleAudio
          document={documentWithProgress}
          provider="kitten"
          selectedSegmentId={currentSegmentId}
          onPlaybackSegment={segmentId => {
            setCurrentSegmentId(segmentId);
            onPlaybackSegment(segmentId);
          }}
        />
      );
    }
    const root = await render(<ProgressSavingReader />);

    await press(findNative(root, 'reader.audio.material.cached')[0]);
    expect(mockQueueStart).toHaveBeenCalledTimes(1);
    expect(
      findNative(root, 'reader.audio.material.progress')[0].props.children,
    ).toBe(`${translate('reader.sentence')} 1/2`);

    // Move to background, advance natively to sentence 2, then return to foreground.
    const emitAppState = async (state: AppStateStatus) => {
      await act(async () => {
        for (const [event, listener] of subscriptions.mock.calls) {
          if (event === 'change') listener(state);
        }
      });
    };
    await emitAppState('background');
    expect(mockQueueStop).not.toHaveBeenCalled();

    snap = {
      state: 'playing',
      itemIndex: 1,
      itemPositionMs: 400,
      timelinePositionMs: 1400,
      totalDurationMs: 2000,
      speed: 1,
      repeatAll: false,
      sequence: 2,
    };
    await emitAppState('active');
    expect(
      findNative(root, 'reader.audio.material.progress')[0].props.children,
    ).toBe(`${translate('reader.sentence')} 2/2`);
    expect(onPlaybackSegment).toHaveBeenLastCalledWith('2');

    await press(findNative(root, 'reader.audio.material.stop')[0]);
    expect(mockQueueStop).toHaveBeenCalled();
  } finally {
    subscriptions.mockRestore();
  }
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

test('Reader shows only the personal note on the annotated occurrence', async () => {
  const root = await render(
    <SentenceText
      text="Echo echo."
      fontSize={18}
      lineSpacing="standard"
      annotations={[
        {
          id: 'note',
          revision: 1,
          kind: 'note',
          color: 'yellow',
          note: 'tiếng vang',
          materialId: 'lesson',
          segmentId: 'sentence',
          contentVersion: 1,
          start: 5,
          end: 9,
          text: 'echo',
        },
      ]}
      marks={[
        { start: 0, end: 4, text: 'Echo', status: 'new', meaning: 'âm vọng' },
        { start: 5, end: 9, text: 'echo', status: 'new', meaning: 'bản AI' },
      ]}
    />,
  );
  expect(findNative(root, 'reader.annotation.inline.0')[0].props.children).toBe(
    'âm vọng',
  );
  expect(findNative(root, 'reader.annotation.inline.5')[0].props.children).toBe(
    'tiếng vang',
  );
});

test.each([null, { model: 'Mini', voice: 'Bella' }])(
  'offline preference plays existing Gemini article without generation (config %p)',
  async config => {
    mockOfflineTts.settingsFor.mockResolvedValue({
      kind: 'right',
      value: config,
    });
    mockOfflineTts.readSentence.mockResolvedValue({
      kind: 'right',
      value: null,
    });
    const asset = { fileId: 'cached-gemini', durationMs: 2000 };
    mockReadGemini.mockResolvedValue({ kind: 'right', value: asset });
    mockPlayMaterial.mockImplementation(async ({ audio, sources }) => {
      expect((await audio.read(sources[0])).value).toEqual(asset);
      return { kind: 'right', value: { played: 1, skipped: 0 } };
    });
    const root = await render(
      <ReaderArticleAudio
        provider="kitten"
        document={{
          id: 'lesson',
          contentVersion: 1,
          segments: [{ id: 'one', text: 'Saved Gemini sentence.' }],
        }}
      />,
    );
    expect(findNative(root, 'reader.audio.material.generate')).toHaveLength(0);
    expect(findNative(root, 'reader.audio.material.offlineSetup')).toHaveLength(
      0,
    );
    await press(findNative(root, 'reader.audio.material.cached')[0]);
    expect(mockPlayMaterial.mock.calls.at(-1)[0].generateMissing).toBe(false);
  },
);

test('offline remains the default when no model or cached audio exists', async () => {
  mockOfflineTts.settingsFor.mockResolvedValue({ kind: 'right', value: null });
  mockReadGemini.mockResolvedValue({ kind: 'right', value: null });
  const onArticle = jest.fn();
  const root = await render(
    <ReaderAudioOptions
      source={{
        materialId: 'lesson',
        contentVersion: 1,
        segmentId: 'one',
        text: 'New sentence.',
      }}
      onSentence={jest.fn()}
      onArticle={onArticle}
    />,
  );
  await press(findNative(root, 'reader.audio.material.open')[0]);
  expect(onArticle).toHaveBeenCalledWith('kitten');
  const setup = jest.fn();
  const article = await render(
    <ReaderArticleAudio
      provider="kitten"
      document={{
        id: 'lesson',
        contentVersion: 1,
        segments: [{ id: 'one', text: 'New sentence.' }],
      }}
      onPrepareOffline={setup}
    />,
  );
  await press(findNative(article, 'reader.audio.material.offlineSetup')[0]);
  expect(setup).toHaveBeenCalledTimes(1);
  expect(findNative(article, 'reader.audio.material.generate')).toHaveLength(0);
});
