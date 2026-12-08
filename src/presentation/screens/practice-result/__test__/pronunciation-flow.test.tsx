import { AppState, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import App from '../../../../../App';
import { pronunciationDetails } from '../../../../../test-utils/pronunciation';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { render, findNative, press } from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
let mockJob = 0;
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
      fileId: '00000000-0000-4000-8000-000000000009',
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
test('saved recording → explicit local scoring → retry appends history without changing the submitted attempt', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await tap(root, 'navigation.tab.library');
  await tap(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Local pronunciation');
  await enter(root, 'library.editor.input.source', 'Hello there.');
  await tap(root, 'library.editor.save');
  await tap(root, 'library.preview.read');
  await tap(root, 'reader.practice.open');
  await tap(root, 'reader.recording.open');
  await tap(root, 'speaking.mode.readAloud');
  await tap(root, 'recording.start');
  await tap(root, 'recording.finish');
  await tap(root, 'speaking.submit');
  const before = (
    await mockConnection.database.execute(
      "SELECT id,reference_text,recording_asset_id FROM practice_attempts WHERE type='speaking'",
    )
  ).rows;
  expect(mockAssess).not.toHaveBeenCalled();
  await tap(root, 'pronunciation.assess');
  expect(findNative(root, 'pronunciation.assessment')).toHaveLength(1);
  expect(findNative(root, 'pronunciation.overall')[0].props.children).toBe(
    '80/100',
  );
  expect(findNative(root, 'pronunciation.details')).toHaveLength(0);
  await tap(root, 'pronunciation.details.toggle');
  expect(findNative(root, 'pronunciation.coverage')).toHaveLength(1);
  await tap(root, 'pronunciation.details.toggle');
  await tap(root, 'pronunciation.word.0');
  expect(findNative(root, 'pronunciation.wordPanel')).toHaveLength(1);
  expect(findNative(root, 'pronunciation.expectedIpa')[0].props.children).toBe(
    '/h/',
  );
  expect(findNative(root, 'pronunciation.save.0')).toHaveLength(0);
  mockAssess.mockImplementationOnce(async () => {
    const details = pronunciationDetails();
    details.words[0].phones[0].kind = 'substitution';
    details.words[0].phones[0].observed = 's';
    return { kind: 'right' as const, value: details };
  });
  await tap(root, 'pronunciation.assess');
  expect(findNative(root, 'pronunciation.assessment')).toHaveLength(1);
  expect(findNative(root, 'pronunciation.history.item.0')).toHaveLength(1);
  await tap(root, 'pronunciation.word.0');
  await tap(root, 'pronunciation.save.0');
  expect(
    (
      await mockConnection.database.execute(
        'SELECT original,correction FROM mistakes',
      )
    ).rows,
  ).toEqual([{ original: 'Hello', correction: '/h/' }]);
  expect(
    findNative(root, 'pronunciation.save.0')[0].props.accessibilityState
      .disabled,
  ).toBe(true);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT pronunciation_job_id FROM assessments',
      )
    ).rows,
  ).toHaveLength(2);
  expect(
    (
      await mockConnection.database.execute(
        "SELECT id,reference_text,recording_asset_id FROM practice_attempts WHERE type='speaking'",
      )
    ).rows,
  ).toEqual(before);
  const scored = mockAssess.mock.calls.length;
  await tap(root, 'pronunciation.history.item.0');
  expect(findNative(root, 'pronunciation.wordPanel')).toHaveLength(0);
  expect(findNative(root, 'pronunciation.assessment')).toHaveLength(1);
  expect(findNative(root, 'pronunciation.history.latest')).toHaveLength(1);
  await tap(root, 'pronunciation.history.latest');
  expect(findNative(root, 'pronunciation.history.latest')).toHaveLength(0);
  expect(mockAssess).toHaveBeenCalledTimes(scored);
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
