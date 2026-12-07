import path from 'node:path';

jest.mock('react-native-unistyles/metro', () => ({
  withUnistylesConfig: (config: unknown) => config,
}));
jest.mock('@react-native/metro-config', () => ({
  getDefaultConfig: () => ({}),
  mergeConfig: (_base: unknown, config: unknown) => config,
}));

const { resolver } = require('../metro.config');
const projectRoot = path.resolve(__dirname, '..');
const provider = path.join(projectRoot, 'src/di/personal-gemini');

describe('Metro production provider composition', () => {
  it.each([
    '@/di/personal-gemini',
    './personal-gemini',
    './personal-gemini.ts',
    provider,
    `${provider}.ts`,
  ])('routes %s to the release provider', moduleName => {
    const resolveRequest = jest.fn();
    const context = {
      dev: false,
      originModulePath: path.join(projectRoot, 'src/di/sample-audio.ts'),
      resolveRequest,
    };

    resolver.resolveRequest(context, moduleName, 'ios');

    expect(resolveRequest).toHaveBeenCalledWith(
      context,
      `${provider}.release`,
      'ios',
    );
  });

  it('keeps the development provider and unrelated relative imports', () => {
    const resolveRequest = jest.fn();
    const context = {
      dev: true,
      originModulePath: path.join(projectRoot, 'src/di/sample-audio.ts'),
      resolveRequest,
    };

    resolver.resolveRequest(context, '@/di/personal-gemini', 'android');
    expect(resolveRequest).toHaveBeenLastCalledWith(
      context,
      provider,
      'android',
    );
    const release = { ...context, dev: false };
    resolver.resolveRequest(release, './local-app', 'android');
    expect(resolveRequest).toHaveBeenLastCalledWith(
      release,
      path.join(projectRoot, 'src/di/local-app'),
      'android',
    );
  });
});
