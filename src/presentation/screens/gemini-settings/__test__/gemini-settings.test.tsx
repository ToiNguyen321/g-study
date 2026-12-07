import { Alert, TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import { geminiSample, personalGemini } from '@/di/personal-gemini';
import { translate } from '@/locales/i18n';
import type { Spec } from '@/specs/NativeGStudyGemini';

import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { findNative, press, render } from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();

jest.mock('@/app/feature-flags', () => ({ isGeminiAvailable: () => true }));

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));

jest.mock('@/specs/NativeGStudyGemini', () => ({
  configurationId: (...args: []) => mockConfigurationId(...args),
  saveKey: (key: string) => mockSaveKey(key),
  removeKey: () => mockRemoveKey(),
  request: (...args: Parameters<Spec['request']>) => mockRequest(...args),
  cancel: (id: string) => mockCancel(id),
  digest: (input: string) => mockDigest(input),
}));

const mockConfigurationId = jest.fn<Promise<string | null>, []>();
const mockSaveKey = jest.fn<Promise<string>, [string]>();
const mockRemoveKey = jest.fn<Promise<void>, []>();
const mockRequest = jest.fn<Promise<string>, Parameters<Spec['request']>>();
const mockCancel = jest.fn();
const mockDigest = jest.fn();

const candidateKey = 'synthetic_key_example';
let currentId: string | null;

function wire(status: number, output?: unknown) {
  return JSON.stringify({
    status,
    body:
      output === undefined
        ? ''
        : JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: { parts: [{ text: JSON.stringify(output) }] },
              },
            ],
          }),
  });
}

beforeEach(() => {
  currentId = null;
  mockConfigurationId.mockReset().mockImplementation(async () => currentId);
  mockSaveKey.mockReset().mockImplementation(async () => {
    currentId = 'opaque-credential-id';
    return currentId;
  });
  mockRemoveKey.mockReset().mockImplementation(async () => {
    currentId = null;
  });
  mockRequest
    .mockReset()
    .mockResolvedValue(wire(200, { translatedText: 'Chào buổi sáng.' }));
  mockDigest.mockReset().mockResolvedValue('a'.repeat(64));
  mockCancel.mockReset();
});

afterAll(() => mockConnection.close());

test('chủ động kiểm tra và lưu key, dịch câu mẫu bằng key đã lưu, thay rồi xóa key', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(findNative(root, 'home.settings')[0]);
  expect(findNative(root, 'settings.gemini.key')).toHaveLength(0);
  const [tools] = findNative(root, 'settings.tools');
  const [ai] = findNative(root, 'settings.ai');
  expect(findNative(ai, 'settings.gemini.open')).toHaveLength(1);
  expect(findNative(tools, 'settings.learning.content')).toHaveLength(1);
  expect(findNative(tools, 'settings.audio.offline')).toHaveLength(1);
  expect(findNative(tools, 'settings.dictionary.offline')).toHaveLength(1);
  await press(findNative(root, 'settings.gemini.open')[0]);
  expect(findNative(root, 'settings.gemini.screen')).toHaveLength(1);
  expect(
    findNative(
      findNative(root, 'settings.gemini.screen.footer')[0],
      'settings.gemini.save',
    ),
  ).toHaveLength(1);
  const input = () =>
    root
      .findAllByType(TextInput)
      .find(node => node.props.testID === 'settings.gemini.key')!;
  const action = (name: string) =>
    findNative(root, `settings.gemini.${name}`)[0];

  expect(mockRequest).not.toHaveBeenCalled();
  expect(input().props.secureTextEntry).toBe(true);
  expect(input().props.value).toBe('');
  await act(() => input().props.onChangeText(candidateKey));
  await press(action('save'));

  expect(mockSaveKey).toHaveBeenCalledWith(candidateKey);
  const [id, model, body, config, key] = mockRequest.mock.calls[0];
  expect(id).toEqual(expect.any(String));
  expect(model).toBe('gemini-3.5-flash-lite');
  expect(config).toBe('');
  expect(key).toBe(candidateKey);
  expect(body).not.toContain(candidateKey);
  expect(JSON.parse(body).contents[0].parts[0].text).toBe(
    JSON.stringify(geminiSample),
  );
  expect(input().props.value).toBe('');

  await press(action('test'));
  expect(mockRequest.mock.calls[1].slice(3)).toEqual([
    'opaque-credential-id',
    '',
  ]);
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.children === 'Chào buổi sáng.',
    ),
  ).toHaveLength(1);

  await act(() => input().props.onChangeText('synthetic_rejected_key'));
  mockRequest.mockResolvedValueOnce(wire(403));
  await press(action('save'));
  expect(mockSaveKey).toHaveBeenCalledTimes(1);
  expect(currentId).toBe('opaque-credential-id');
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.children === translate('settings.gemini.error.unauthorized'),
    ),
  ).toHaveLength(1);
  const discard = jest
    .spyOn(Alert, 'alert')
    .mockImplementation((_title, _message, buttons) => {
      buttons?.find(button => button.style === 'destructive')?.onPress?.();
    });
  try {
    await press(findNative(root, 'settings.gemini.header.back')[0]);
  } finally {
    discard.mockRestore();
  }
  await press(findNative(root, 'settings.gemini.open')[0]);
  expect(input().props.value).toBe('');

  mockSaveKey.mockImplementationOnce(async () => {
    currentId = 'replacement-credential-id';
    return currentId;
  });
  await act(() => input().props.onChangeText('synthetic_replacement_key'));
  await press(action('save'));
  expect(mockSaveKey).toHaveBeenLastCalledWith('synthetic_replacement_key');
  expect(input().props.value).toBe('');

  await press(action('remove'));
  expect(mockRemoveKey).toHaveBeenCalledTimes(1);
  expect(action('test')).toBeUndefined();
  expect(await personalGemini.configuration()).toEqual({
    kind: 'right',
    value: null,
  });
});

test('voice-only save stays local, preserves learning settings and is shown after reopening', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  const before = (
    await mockConnection.database.execute(
      'SELECT daily_review_goal,locale FROM language_profiles WHERE deleted_at IS NULL',
    )
  ).rows;
  await press(findNative(root, 'home.settings')[0]);
  await press(findNative(root, 'settings.gemini.open')[0]);
  await press(findNative(root, 'settings.learning.voice.Aoede')[0]);
  await press(findNative(root, 'settings.gemini.save')[0]);
  expect(mockRequest).not.toHaveBeenCalled();
  expect(mockSaveKey).not.toHaveBeenCalled();
  expect(findNative(root, 'settings.gemini.saved')).toHaveLength(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT daily_review_goal,locale FROM language_profiles WHERE deleted_at IS NULL',
      )
    ).rows,
  ).toEqual(before);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT preferred_voice FROM language_profiles WHERE deleted_at IS NULL',
      )
    ).rows,
  ).toEqual([{ preferred_voice: 'Aoede' }]);
  await press(findNative(root, 'settings.gemini.header.back')[0]);
  expect(
    findNative(root, 'settings.gemini.open')[0].props.accessibilityLabel,
  ).toContain('Aoede');
  await press(findNative(root, 'settings.gemini.open')[0]);
  expect(
    findNative(root, 'settings.learning.voice.Aoede')[0].props
      .accessibilityState.selected,
  ).toBe(true);
});

test('phân loại lỗi và chỉ lưu khi Gemini trả về kết quả dịch hợp lệ', async () => {
  const signal = new AbortController().signal;
  expect(await personalGemini.save('  invalid  ', signal)).toMatchObject({
    error: { code: 'invalidInput' },
  });
  expect(mockRequest).not.toHaveBeenCalled();
  for (const [response, code] of [
    [wire(429), 'quota'],
    [wire(200, { unexpected: true }), 'invalidResponse'],
    [wire(302), 'unavailable'],
  ]) {
    mockRequest.mockResolvedValueOnce(response);
    expect(await personalGemini.save(candidateKey, signal)).toMatchObject({
      error: { code },
    });
  }
  expect(mockSaveKey).not.toHaveBeenCalled();
});

test('hủy native request đang kiểm tra và giữ nguyên cấu hình', async () => {
  currentId = 'previous-id';
  const controller = new AbortController();
  let complete!: (value: string) => void;
  mockRequest.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        complete = resolve;
      }),
  );
  const pending = personalGemini.save(candidateKey, controller.signal);
  controller.abort();
  expect(mockCancel).toHaveBeenCalledWith(mockRequest.mock.calls[0][0]);
  complete(wire(200, { translatedText: 'Chào buổi sáng.' }));
  expect(await pending).toMatchObject({ error: { code: 'cancelled' } });
  expect(mockSaveKey).not.toHaveBeenCalled();
  expect(currentId).toBe('previous-id');
});

test('service giữ yêu cầu xác nhận trước khi gửi dữ liệu thật', async () => {
  await render(<App />);
  currentId = 'previous-id';
  const service = await personalGemini.service('owner');
  expect(
    await service?.generate({
      task: 'translate',
      input: { ...geminiSample, text: 'Private learning text.' },
    }),
  ).toMatchObject({ error: { code: 'consentRequired' } });
  expect(mockRequest).not.toHaveBeenCalled();
});

test('làm sạch key dán vào, chấp nhận key AQ. chứa dấu chấm, xử lý part thought và fallback model khi 404', async () => {
  const signal = new AbortController().signal;
  mockRequest.mockResolvedValueOnce(wire(404)).mockResolvedValueOnce(
    JSON.stringify({
      status: 200,
      body: JSON.stringify({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                { thought: true, text: 'thinking' },
                { text: '```json\n{"translatedText":"Xin chào."}\n```' },
              ],
            },
          },
        ],
      }),
    }),
  );

  const pasted = ' " \u200Bsynthetic_key_example\n " ';
  expect(await personalGemini.save(pasted, signal)).toEqual({
    kind: 'right',
    value: undefined,
  });
  expect(mockSaveKey).toHaveBeenCalledWith(candidateKey);
  expect(mockRequest.mock.calls[0][1]).toBe('gemini-3.5-flash-lite');
  expect(mockRequest.mock.calls[1][1]).toBe('gemini-2.5-flash-lite');

  const aqKey = 'AQ.synthetic_dot_key_example_123456';
  mockRequest.mockResolvedValueOnce(wire(200, { translatedText: 'Chào.' }));
  expect(await personalGemini.save(aqKey, signal)).toEqual({
    kind: 'right',
    value: undefined,
  });
  expect(mockSaveKey).toHaveBeenCalledWith(aqKey);
});
