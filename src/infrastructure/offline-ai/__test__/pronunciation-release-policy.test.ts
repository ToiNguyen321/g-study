import { translate } from '@/locales/i18n';
jest.mock('@/specs/NativeGStudyPronunciation', () => ({
  status: async () => JSON.stringify({ supported: true }),
}));
jest.mock('../native-model-pack', () => ({
  createNativeModelPackInstaller: jest.fn(),
}));
const originalDebug = __DEV__;
afterEach(() => {
  Object.defineProperty(global, '__DEV__', {
    value: originalDebug,
    configurable: true,
    writable: true,
  });
  jest.dontMock('../pronunciation-release-policy.json');
});
test('production scoring is explicitly experimental and retains the reference-score notice', () => {
  Object.defineProperty(global, '__DEV__', {
    value: false,
    configurable: true,
    writable: true,
  });
  jest.isolateModules(() => {
    const { pronunciationModels } = require('../pronunciation-models');
    expect(pronunciationModels.runtime.available).toBe(true);
    expect(pronunciationModels.qaPreview).toBe(true);
    expect(translate('pronunciation.qaPreview')).toContain('kết quả tham khảo');
  });
});
test.each(
  [false, true].flatMap(debug => [
    { debug, channel: 'disabled', noticeRequired: true },
    { debug, channel: 'experimental', noticeRequired: false },
  ]),
)(
  'every build requires the approved channel and notice: %j',
  ({ debug, ...policy }) => {
    Object.defineProperty(global, '__DEV__', {
      value: debug,
      configurable: true,
      writable: true,
    });
    jest.doMock('../pronunciation-release-policy.json', () => policy);
    jest.isolateModules(() => {
      const { pronunciationModels } = require('../pronunciation-models');
      expect(pronunciationModels.runtime.available).toBe(false);
      expect(pronunciationModels.qaPreview).toBe(false);
    });
  },
);
