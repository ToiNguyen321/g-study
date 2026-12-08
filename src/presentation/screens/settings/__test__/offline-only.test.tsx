import { Text as NativeText, TextInput } from 'react-native';
import { act } from 'react-test-renderer';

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
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));

beforeEach(() => jest.clearAllMocks());
afterAll(() => mockConnection.close());

test('the app removes cloud entry points and still offers local study tools', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  const tap = (id: string) => {
    const [target] = findNative(root, id);
    if (!target) throw new Error(`Expected action ${id}.`);
    return press(target);
  };
  const tab = (label: string) =>
    press(
      findByRole(root, 'tab').find(
        item => item.props.accessibilityLabel === label,
      )!,
    );
  const enter = (id: string, text: string) => {
    const input = root
      .findAllByType(TextInput)
      .find(item => item.props.testID === id);
    return act(async () => input!.props.onChangeText(text));
  };
  const screenText = (id: string) =>
    findNative(root, id)[0]
      .findAllByType(NativeText)
      .map(node => node.props.children)
      .join('\n');

  await tap('home.settings');
  expect(findNative(root, 'settings.gemini.open')).toHaveLength(0);
  // An optional native module absent from this binary must not expose setup UI.
  expect(findNative(root, 'settings.pronunciation.offline')).toHaveLength(0);
  expect(findNative(root, 'settings.audio.offline')).toHaveLength(1);
  expect(findNative(root, 'settings.dictionary.offline')).toHaveLength(1);
  await tap('settings.about.open');
  expect(screenText('settings.about.screen')).toContain('GStudy');
  expect(findNative(root, 'settings.about.highlights')).toHaveLength(1);
  await tap('settings.about.licenses.toggle');
  expect(screenText('settings.about.license.content')).toContain(
    'https://developers.google.com/ml-kit/terms',
  );
  await tap('settings.about.screen.header.back');
  await tap('settings.privacy.open');
  let copy = screenText('settings.privacy.screen');
  expect(copy).toContain('Trẻ em và người đại diện');
  expect(copy).not.toMatch(/gemini/i);
  await tap('settings.privacy.screen.header.back');
  await tap('settings.terms.open');
  copy = screenText('settings.terms.screen');
  expect(copy).toContain('Mục đích học tập');
  expect(copy).not.toMatch(/gemini/i);
  await tap('settings.terms.screen.header.back');
  await tap('settings.data.backup');
  expect(screenText('backup.screen.root')).not.toMatch(/gemini/i);
  expect(findNative(root, 'backup.export')).toHaveLength(1);
  await tap('backup.header.back');
  await tab(translate('home.title'));
  await tap('analytics.home.progress');
  expect(findNative(root, 'progress.overview.screen')).toHaveLength(1);
  expect(findNative(root, 'studyReport.open')).toHaveLength(0);

  await tap('progress.header.back');
  await tab(translate('library.title'));
  await tap('library.button.add');
  await enter('library.editor.input.title', 'Offline practice');
  await enter('library.editor.input.source', 'Hello world. Next sentence.');
  await tap('library.editor.save');
  await tap('library.preview.read');
  await tap('reader.controls.toggle');
  expect(findNative(root, 'reader.translation.translateAll')).toHaveLength(0);
  expect(findNative(root, 'reader.mode.bilingual')).toHaveLength(1);
  await tap('reader.mode.bilingual');
  await tap('reader.sentenceTools.open');
  expect(findNative(root, 'reader.translation.quick')).toHaveLength(0);
  await tap('reader.annotation.create');
  expect(findNative(root, 'reader.annotation.explainKeyword')).toHaveLength(0);
  await tap('app.sheet.dismiss');
  await tap('reader.sentenceTools.open');
  await tap('reader.translation.edit');
  expect(findNative(root, 'translation.editor.suggest')).toHaveLength(0);
  const manualTranslation = 'Xin chào thế giới.';
  await enter('translation.editor.input', manualTranslation);
  await tap('translation.editor.save');
  expect(findNative(root, 'translation.editor.root')).toHaveLength(0);
  expect(
    root
      .findAllByType(NativeText)
      .some(node => node.props.children === manualTranslation),
  ).toBe(true);
  await tap('reader.audio.open');
  expect(findNative(root, 'reader.audio.provider.gemini')).toHaveLength(0);
  await tap('reader.audio.sentence.open');
  expect(findNative(root, 'reader.audio.provider.setup')).toHaveLength(1);
  expect(findNative(root, 'sampleAudio.voice.options')).toHaveLength(0);
});
