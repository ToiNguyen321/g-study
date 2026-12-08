import { Alert, AppState, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import { translate } from '@/locales/i18n';
import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findNative,
  press,
  render,
  skipOnboarding,
} from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
let mockReady = true;
const mockDownload = jest.fn<Promise<void>, [boolean]>(async () => {
  mockReady = true;
});
const mockTranslate = jest.fn<Promise<string>, [string, string, string]>(
  async () => 'Dịch một chạm.',
);
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyTranslation', () => ({
  status: async () =>
    JSON.stringify({
      supported: true,
      ready: mockReady,
      model: 'one-action-sdk:vi',
    }),
  download: (cellular: boolean) => mockDownload(cellular),
  translate: (text: string, source: string, target: string) =>
    mockTranslate(text, source, target),
  close: async () => {},
  remove: async () => {
    mockReady = false;
  },
}));
afterAll(() => mockConnection.close());
beforeEach(() => {
  jest.useFakeTimers({
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'],
  });
  mockReady = true;
  mockDownload.mockClear();
  mockTranslate.mockClear();
  AppState.currentState = 'active';
});
afterEach(async () => {
  await act(async () => {
    jest.runOnlyPendingTimers();
  });
  jest.useRealTimers();
});
async function tap(root: ReactTestInstance, id: string) {
  const node = findNative(root, id)[0];
  if (!node) throw Error(`Missing action ${id}`);
  await press(node);
}
async function enter(root: ReactTestInstance, id: string, text: string) {
  const node = root
    .findAllByType(TextInput)
    .find(input => input.props.testID === id);
  if (!node) throw Error(`Missing input ${id}`);
  await act(async () => node.props.onChangeText(text));
}
async function openReader(title: string, source: string) {
  const root = await render(<App />);
  await skipOnboarding(root);
  await tap(root, 'navigation.tab.library');
  await tap(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', title);
  await enter(root, 'library.editor.input.source', source);
  await tap(root, 'library.editor.save');
  await tap(root, 'library.preview.read');
  return root;
}

test('one Reader action translates, persists and displays without an editor; reopening reuses the saved result', async () => {
  const root = await openReader(
    'One action fixture',
    'Translate this sentence.',
  );
  expect(mockTranslate).not.toHaveBeenCalled();
  expect(
    findNative(root, 'reader.translation.action')[0].props.accessibilityLabel,
  ).toBe(translate('offlineTranslation.translate'));
  expect(translate('offlineTranslation.translate')).toBe(
    'Dịch với Google (Offline)',
  );
  await tap(root, 'reader.translation.action');
  expect(mockTranslate).toHaveBeenCalledWith(
    'Translate this sentence.',
    'en',
    'vi',
  );
  expect(findNative(root, 'translation.editor.root')).toHaveLength(0);
  expect(findNative(root, 'reader.translation.current')[0].props.children).toBe(
    'Dịch một chạm.',
  );
  expect(findNative(root, 'offlineTranslation.attribution')).toHaveLength(1);
  expect(findNative(root, 'offlineTranslation.badge')).toHaveLength(1);
  const saved = await mockConnection.database.execute(
    "SELECT translated_text, provider FROM translations WHERE translated_text = 'Dịch một chạm.'",
  );
  expect(saved.rows).toEqual([
    { translated_text: 'Dịch một chạm.', provider: 'google-mlkit' },
  ]);
  await tap(root, 'reader.translation.action');
  await tap(root, 'reader.translation.action');
  const material = await mockConnection.database.execute(
    "SELECT id FROM materials WHERE title = 'One action fixture'",
  );
  await tap(root, 'reader.header.back');
  await tap(root, `library.read.${material.rows[0].id}`);
  await tap(root, 'reader.translation.action');
  expect(findNative(root, 'reader.translation.current')[0].props.children).toBe(
    'Dịch một chạm.',
  );
  expect(mockTranslate).toHaveBeenCalledTimes(1);
  expect(mockDownload).not.toHaveBeenCalled();
});

test('first-time download stays explicit and compact, then the Reader action uses the installed model', async () => {
  mockReady = false;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const root = await openReader(
      'Model once fixture',
      'A different sentence.',
    );
    await tap(root, 'reader.translation.action');
    expect(mockTranslate).not.toHaveBeenCalled();
    expect(mockDownload).not.toHaveBeenCalled();
    expect(findNative(root, 'translation.editor.root')).toHaveLength(0);
    await tap(root, 'offlineTranslation.download');
    await act(async () => {
      alert.mock.calls.at(-1)?.[2]?.[1]?.onPress?.();
    });
    expect(mockDownload).toHaveBeenCalledTimes(1);
    expect(findNative(root, 'offlineTranslation.remove')).toHaveLength(0);
    await tap(root, 'app.sheet.dismiss');
    await tap(root, 'reader.translation.action');
    expect(mockTranslate).toHaveBeenCalledWith(
      'A different sentence.',
      'en',
      'vi',
    );
    expect(mockDownload).toHaveBeenCalledTimes(1);
  } finally {
    alert.mockRestore();
  }
});

test('a duplicate tap or a late background result cannot create another request or translation row', async () => {
  const subscriptions = jest.spyOn(AppState, 'addEventListener');
  let finish!: (text: string) => void;
  mockTranslate.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  try {
    const root = await openReader('Canceled fixture', 'A pending sentence.');
    await tap(root, 'reader.translation.action');
    expect(
      findNative(root, 'reader.translation.action')[0].props.accessibilityState
        .busy,
    ).toBe(true);
    await tap(root, 'reader.translation.action');
    expect(mockTranslate).toHaveBeenCalledTimes(1);
    await act(async () => {
      for (const [event, listener] of subscriptions.mock.calls)
        if (event === 'change') listener('background');
      finish('Do not save a stale result.');
    });
    const rows = await mockConnection.database.execute(
      "SELECT id FROM translations WHERE translated_text = 'Do not save a stale result.'",
    );
    expect(rows.rows).toHaveLength(0);
  } finally {
    subscriptions.mockRestore();
  }
});
