import { Text as NativeText, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findNative,
  press,
  render,
  skipOnboarding,
} from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
const sourceSentences = [
  'First sentence.',
  'Second sentence.',
  'Third sentence.',
];
const mockTranslate = jest.fn(
  async (text: string, _source: string, _target: string) =>
    `Bản dịch câu ${sourceSentences.indexOf(text) + 1}.`,
);
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
// T25 owns the article action: actual local service/use case/SQLite, with only
// the ML Kit native SDK boundary replaced. No key or Gemini batch request.
jest.mock('@/specs/NativeGStudyTranslation', () => ({
  status: async () =>
    JSON.stringify({ supported: true, ready: true, model: 'qa-sdk:vi' }),
  translate: (text: string, source: string, target: string) =>
    mockTranslate(text, source, target),
  close: async () => {},
  download: jest.fn(),
  remove: async () => {},
}));
afterAll(() => mockConnection.close());

async function enter(root: ReactTestInstance, id: string, value: string) {
  const input = root
    .findAllByType(TextInput)
    .find(node => node.props.testID === id);
  if (!input) throw Error(`Expected field ${id}`);
  await act(async () => input.props.onChangeText(value));
}
const allText = (root: ReactTestInstance) =>
  root.findAllByType(NativeText).map(node => String(node.props.children));

test('Reader explicitly translates each missing sentence offline, saves all rows and can hide the translations', async () => {
  const root = await render(<App />);
  const tap = async (id: string) => press(findNative(root, id)[0]);
  await skipOnboarding(root);
  await tap('navigation.tab.library');
  await tap('library.button.add');
  await enter(root, 'library.editor.input.title', 'QA offline article');
  await enter(root, 'library.editor.input.source', sourceSentences.join(' '));
  await tap('library.editor.save');
  await tap('library.preview.read');
  expect(mockTranslate).not.toHaveBeenCalled();
  await tap('reader.controls.toggle');
  await tap('reader.translation.translateAll');
  expect(mockTranslate.mock.calls).toEqual(
    sourceSentences.map(text => [text, 'en', 'vi']),
  );
  const expected = [1, 2, 3].map(index => `Bản dịch câu ${index}.`);
  for (const text of expected) expect(allText(root)).toContain(text);
  const { rows } = await mockConnection.database.execute(
    'SELECT translated_text, origin, provider FROM translations ORDER BY translated_text ASC',
  );
  expect(rows).toEqual(
    expected.map(translated_text => ({
      translated_text,
      origin: 'ai',
      provider: 'google-mlkit',
    })),
  );
  await tap('reader.controls.toggle');
  expect(findNative(root, 'reader.translation.translateAll')).toHaveLength(0);
  expect(findNative(root, 'reader.translation.retranslateAll')).toHaveLength(1);
  await tap('reader.mode.original');
  for (const text of expected) expect(allText(root)).not.toContain(text);
});
