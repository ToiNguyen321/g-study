import { Alert, AppState, Text as NativeText, TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { findNative, press, render } from '../../../../../test-utils/render';
import { translate } from '@/locales/i18n';

const mockConnection = openTestDatabase();
let mockReady = false;
const mockDownload = jest.fn<Promise<void>, [boolean]>(async () => {
  mockReady = true;
});
const mockTranslate = jest.fn(
  async (_text: string, _source: string, _target: string) =>
    'Xin chào thế giới.',
);

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyTranslation', () => ({
  status: async () =>
    JSON.stringify({
      supported: true,
      ready: mockReady,
      model: 'fixture-sdk:vi:revision-unknown',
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

test('Reader preserves a manual draft while downloading, then previews and explicitly saves local translation', async () => {
  jest.useFakeTimers({
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'],
  });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const root = await render(<App />);
    const tap = async (id: string) => {
      const node = findNative(root, id)[0];
      if (!node) throw new Error(`Expected ${id}.`);
      await press(node);
    };
    const enter = async (id: string, value: string) => {
      const input = root
        .findAllByType(TextInput)
        .find(node => node.props.testID === id);
      if (!input) throw new Error(`Expected input ${id}.`);
      await act(async () => {
        input.props.onChangeText(value);
      });
    };
    const skip = findNative(root, 'onboarding.skip')[0];
    if (skip) await press(skip);
    await tap('navigation.tab.library');
    await tap('library.button.add');
    await enter('library.editor.input.title', 'QA local translation');
    await enter('library.editor.input.source', 'Hello world. Next sentence.');
    await tap('library.editor.save');
    await tap('library.preview.read');
    await tap('reader.sentenceTools.open');
    await tap('reader.translation.edit');
    await enter('translation.editor.input', 'My manual draft');
    await tap('translation.editor.suggest');
    expect(mockDownload).not.toHaveBeenCalled();
    expect(mockTranslate).not.toHaveBeenCalled();
    expect(findNative(root, 'offlineTranslation.models')).toHaveLength(1);

    await tap('offlineTranslation.download');
    expect(alert).toHaveBeenLastCalledWith(
      translate('offlineTranslation.download'),
      translate('offlineTranslation.confirmNetwork'),
      expect.any(Array),
    );
    const buttons = alert.mock.calls[alert.mock.calls.length - 1][2];
    await act(async () => {
      buttons?.[1]?.onPress?.();
    });
    expect(mockDownload).toHaveBeenCalledWith(false);
    expect(mockTranslate).not.toHaveBeenCalled();
    expect(findNative(root, 'offlineTranslation.models')).toHaveLength(0);
    expect(
      root
        .findAllByType(TextInput)
        .find(node => node.props.testID === 'translation.editor.input')?.props
        .value,
    ).toBe('My manual draft');

    await tap('translation.editor.suggest');
    expect(mockTranslate).toHaveBeenCalledWith('Hello world.', 'en', 'vi');
    expect(findNative(root, 'translation.editor.preview')).toHaveLength(1);
    expect(findNative(root, 'offlineTranslation.attribution')).toHaveLength(1);
    await tap('translation.editor.applyAndSave');
    // The manual draft must survive until replacement is explicitly confirmed.
    expect(alert).toHaveBeenLastCalledWith(
      translate('offlineTranslation.replaceTitle'),
      translate('offlineTranslation.replaceDescription'),
      expect.any(Array),
    );
    expect(findNative(root, 'translation.editor.root')).toHaveLength(1);
    const replace = alert.mock.calls[alert.mock.calls.length - 1][2];
    await act(async () => {
      replace?.[1]?.onPress?.();
    });
    expect(findNative(root, 'translation.editor.root')).toHaveLength(0);
    const rows = await mockConnection.database.execute(
      'SELECT translated_text, origin, provider FROM translations',
    );
    expect(rows.rows).toEqual([
      expect.objectContaining({
        translated_text: 'Xin chào thế giới.',
        origin: 'ai',
        provider: 'google-mlkit',
      }),
    ]);
    expect(
      root
        .findAllByType(NativeText)
        .some(node => node.props.children === 'Xin chào thế giới.'),
    ).toBe(true);
    const assessments = await mockConnection.database.execute(
      'SELECT count(*) AS total FROM assessments',
    );
    expect(assessments.rows[0].total).toBe(0);
  } finally {
    alert.mockRestore();
    jest.clearAllTimers();
    jest.useRealTimers();
  }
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
