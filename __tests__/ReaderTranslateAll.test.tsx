/// <reference types="node" />

import { createHash as mockCreateHash } from 'node:crypto';
import { Text as NativeText, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import { translate } from '@/locales/i18n';
import type { Spec } from '@/specs/NativeGStudyGemini';

import App from '../App';
import { openTestDatabase } from '../test-utils/open-test-database';
import { findByRole, findNative, press, render } from '../test-utils/render';

const mockConnection = openTestDatabase();
const mockRequest = jest.fn<Promise<string>, Parameters<Spec['request']>>();
let mockKeyId: string | null = null;

jest.mock('@/app/feature-flags', () => ({ isGeminiAvailable: () => true }));

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyGemini', () => ({
  configurationId: async () => mockKeyId,
  saveKey: async () => {
    mockKeyId = 'fixture-key-id';
    return mockKeyId;
  },
  removeKey: async () => {
    mockKeyId = null;
  },
  request: (...args: Parameters<Spec['request']>) => mockRequest(...args),
  cancel: jest.fn(),
  digest: async (text: string) =>
    mockCreateHash('sha256').update(text).digest('hex'),
}));

beforeEach(() => {
  mockKeyId = null;
  mockRequest.mockReset();
});
afterAll(() => mockConnection.close());

function wire(output: unknown) {
  return JSON.stringify({
    status: 200,
    body: JSON.stringify({
      candidates: [
        {
          finishReason: 'STOP',
          content: { parts: [{ text: JSON.stringify(output) }] },
        },
      ],
    }),
  });
}

async function enter(root: ReactTestInstance, id: string, text: string) {
  const input = root
    .findAllByType(TextInput)
    .find(node => node.props.testID === id);
  if (!input) throw new Error(`Expected input ${id}.`);
  await act(async () => input.props.onChangeText(text));
}

function allText(root: ReactTestInstance): string[] {
  return root
    .findAllByType(NativeText)
    .map(node => String(node.props.children));
}

test('dịch cả bài AI theo lô, lưu từng câu vào SQLite và hỗ trợ ẩn/hiện toàn bài', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);

  // Configure personal Gemini key first so AI features are enabled.
  mockRequest.mockResolvedValueOnce(
    wire({ translatedText: 'Chào buổi sáng.' }),
  );
  await press(findNative(root, 'home.settings')[0]);
  await press(findNative(root, 'settings.gemini.open')[0]);
  await enter(root, 'settings.gemini.key', 'AIzaSyFixtureKey_1234567890abcdef');
  await press(findNative(root, 'settings.gemini.save')[0]);
  await press(findNative(root, 'settings.gemini.header.back')[0]);
  expect(findNative(root, 'settings.header.back')).toHaveLength(0);
  await press(
    findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('home.title'),
    )!,
  );

  mockRequest.mockReset();
  mockRequest.mockImplementation(async (_id, _model, body) => {
    const parsed = JSON.parse(body) as {
      contents: { parts: { text: string }[] }[];
    };
    const payload = JSON.parse(parsed.contents[0].parts[0].text) as {
      items?: { id: string; text: string }[];
    };
    const items = payload.items ?? [];
    return wire({
      translations: items.map((item, idx) => ({
        id: item.id,
        translatedText: `Bản dịch câu ${idx + 1}.`,
      })),
    });
  });

  const libraryTab = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  );
  if (!libraryTab) throw new Error('Expected Library tab.');
  await press(libraryTab);

  await press(findNative(root, 'library.button.add')[0]);
  await enter(root, 'library.editor.input.title', 'Whole article translate');
  await enter(
    root,
    'library.editor.input.source',
    'First sentence. Second sentence. Third sentence.',
  );
  await press(findNative(root, 'library.editor.save')[0]);
  await press(findNative(root, 'library.preview.read')[0]);

  expect(findNative(root, 'reader.translation.translateAll')).toHaveLength(0);
  await press(findNative(root, 'reader.controls.toggle')[0]);
  expect(findNative(root, 'reader.translation.translateAll')).toHaveLength(1);
  await press(findNative(root, 'reader.translation.translateAll')[0]);

  // Entire 3-sentence article is translated in a single batch Gemini request.
  expect(mockRequest).toHaveBeenCalledTimes(1);

  // All 3 translations are persisted and shown immediately in bilingual mode.
  const texts = allText(root);
  expect(texts).toContain('Bản dịch câu 1.');
  expect(texts).toContain('Bản dịch câu 2.');
  expect(texts).toContain('Bản dịch câu 3.');

  const rows = (
    await mockConnection.database.execute(
      'SELECT translated_text, origin FROM translations ORDER BY translated_text ASC',
    )
  ).rows;
  expect(rows).toEqual([
    { translated_text: 'Bản dịch câu 1.', origin: 'ai' },
    { translated_text: 'Bản dịch câu 2.', origin: 'ai' },
    { translated_text: 'Bản dịch câu 3.', origin: 'ai' },
  ]);

  await press(findNative(root, 'reader.controls.toggle')[0]);
  expect(findNative(root, 'reader.translation.translateAll')).toHaveLength(0);
  expect(findNative(root, 'reader.translation.retranslateAll')).toHaveLength(1);
  await press(findNative(root, 'reader.mode.original')[0]);
  const hiddenTexts = allText(root);
  expect(hiddenTexts).not.toContain('Bản dịch câu 1.');
  expect(hiddenTexts).not.toContain('Bản dịch câu 2.');
  expect(hiddenTexts).not.toContain('Bản dịch câu 3.');
});
