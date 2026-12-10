import { AppState, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import App from '../../../../../App';
import { pronunciationDetails } from '../../../../../test-utils/pronunciation';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { render, findNative, press } from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
let mockJob = 0;
let mockRecording = 9;
const mockAssess = jest.fn(async () => ({
  kind: 'right' as const,
  value: pronunciationDetails(),
}));
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
// The fake acoustic boundary exercises the real UI, use case and SQLite writer;
// it makes no assertion about native decoding or model quality.
jest.mock('@/infrastructure/offline-ai/pronunciation-models', () => ({
  pronunciationModels: {
    runtime: {
      available: true,
      status: async () => ({
        kind: 'right',
        value: {
          supported: true,
          resource: 'ready',
          engineVersion: 'test-engine',
          artifactVersion: 'test-en',
          scoringVersion: 'test-scoring',
        },
      }),
      assess: () => mockAssess(),
    },
    createJobId: async () =>
      `00000000-0000-4000-8000-${String(++mockJob).padStart(12, '0')}`,
  },
}));
jest.mock('@/specs/NativeGStudyMedia', () => ({
  requestMicrophone: async () => 'granted',
  recordStart: async () => {},
  recordCancel: async () => {},
  recordState: async () =>
    JSON.stringify({ durationMs: 1400, finished: false }),
  recordFinish: async () =>
    JSON.stringify({
      fileId: `00000000-0000-4000-8000-${String(++mockRecording).padStart(
        12,
        '0',
      )}`,
      checksum: 'a'.repeat(64),
      byteLength: 5120,
      durationMs: 1400,
    }),
  recordingMatches: async () => true,
  removeRecording: async () => {},
  stop: async () => {},
}));
afterAll(() => mockConnection.close());

async function tap(root: ReactTestInstance, id: string) {
  const node = findNative(root, id)[0];
  if (!node) throw new Error(`Expected ${id}`);
  await press(node);
}
async function enter(root: ReactTestInstance, id: string, value: string) {
  const node = root
    .findAllByType(TextInput)
    .find(item => item.props.testID === id);
  if (!node) throw new Error(`Expected ${id}`);
  await act(async () => node.props.onChangeText(value));
}
test('stop-and-assess persists once and displays the score without submit/assess taps; history does not rescore', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await tap(root, 'navigation.tab.library');
  await tap(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Direct pronunciation');
  await enter(root, 'library.editor.input.source', 'Hello there.');
  await tap(root, 'library.editor.save');
  await tap(root, 'library.preview.read');
  await tap(root, 'reader.practice.open');
  await tap(root, 'reader.recording.open');
  await tap(root, 'recording.start');
  expect(mockAssess).not.toHaveBeenCalled();
  const finish = findNative(root, 'pronunciation.finishAndAssess')[0];
  await act(async () => {
    const event = { currentTarget: 1, target: 1, nativeEvent: {} };
    finish.props.onClick(event);
    finish.props.onClick(event);
  });
  expect(mockAssess).toHaveBeenCalledTimes(1);
  expect(findNative(root, 'pronunciation.overall')[0].props.children).toBe(
    '80/100',
  );
  expect(
    (
      await mockConnection.database.execute(
        "SELECT id FROM practice_attempts WHERE type='speaking'",
      )
    ).rows,
  ).toHaveLength(1);
  expect(
    (await mockConnection.database.execute('SELECT id FROM assessments')).rows,
  ).toHaveLength(1);
  await tap(root, 'speaking.result.header.back');
  await tap(root, 'speaking.history.item');
  expect(mockAssess).toHaveBeenCalledTimes(1);
  expect(findNative(root, 'pronunciation.overall')[0].props.children).toBe(
    '80/100',
  );
});

test('a draft can be submitted and assessed in one action; failure preserves it for explicit retry', async () => {
  const before = mockAssess.mock.calls.length;
  mockAssess.mockRejectedValueOnce(new Error('QA engine failure'));
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await tap(root, 'navigation.tab.library');
  await tap(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Draft pronunciation');
  await enter(root, 'library.editor.input.source', 'Hello there.');
  await tap(root, 'library.editor.save');
  await tap(root, 'library.preview.read');
  await tap(root, 'reader.practice.open');
  await tap(root, 'reader.recording.open');
  await tap(root, 'recording.start');
  await tap(root, 'recording.finish');
  expect(mockAssess).toHaveBeenCalledTimes(before);
  await tap(root, 'pronunciation.submitAndAssess');
  expect(mockAssess).toHaveBeenCalledTimes(before + 1);
  expect(findNative(root, 'speaking.result.root')).toHaveLength(1);
  const attempts = (
    await mockConnection.database.execute(
      "SELECT id FROM practice_attempts WHERE type='speaking'",
    )
  ).rows;
  await tap(root, 'pronunciation.assess');
  expect(mockAssess).toHaveBeenCalledTimes(before + 2);
  expect(findNative(root, 'pronunciation.overall')[0].props.children).toBe(
    '80/100',
  );
  expect(
    (
      await mockConnection.database.execute(
        "SELECT id FROM practice_attempts WHERE type='speaking'",
      )
    ).rows,
  ).toEqual(attempts);
});

// Foreground is an explicit native boundary condition; RN Jest supplies an unknown state.
let previousAppState: typeof AppState.currentState;
beforeEach(() => {
  previousAppState = AppState.currentState;
  AppState.currentState = 'active';
});
afterEach(() => {
  AppState.currentState = previousAppState;
});

test('stop-and-assess starts delayed scoring immediately and opens a completed result without a second action', async () => {
  let complete!: (value: {
    kind: 'right';
    value: ReturnType<typeof pronunciationDetails>;
  }) => void;
  mockAssess.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        complete = resolve;
      }),
  );
  const before = mockAssess.mock.calls.length;
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await tap(root, 'navigation.tab.library');
  await tap(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Delayed pronunciation');
  await enter(root, 'library.editor.input.source', 'Hello there.');
  await tap(root, 'library.editor.save');
  await tap(root, 'library.preview.read');
  await tap(root, 'reader.practice.open');
  await tap(root, 'reader.recording.open');
  await tap(root, 'recording.start');
  await tap(root, 'pronunciation.finishAndAssess');
  expect(mockAssess).toHaveBeenCalledTimes(before + 1);
  expect(findNative(root, 'speaking.result.root')).toHaveLength(0);
  expect(findNative(root, 'recording.screen.root')).toHaveLength(1);
  expect(
    findNative(root, 'pronunciation.submitAndAssess')[0].props
      .accessibilityState.busy,
  ).toBe(true);
  await act(async () =>
    complete({ kind: 'right', value: pronunciationDetails() }),
  );
  expect(findNative(root, 'speaking.result.root')).toHaveLength(1);
  expect(findNative(root, 'pronunciation.overall')[0].props.children).toBe(
    '80/100',
  );
  expect(mockAssess).toHaveBeenCalledTimes(before + 1);
});
