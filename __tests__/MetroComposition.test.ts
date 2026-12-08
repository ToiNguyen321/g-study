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
test.each([true, false])(
  'resolves aliases and relative modules with dev=%s',
  dev => {
    const resolveRequest = jest.fn();
    const context = {
      dev,
      originModulePath: path.join(projectRoot, 'src/di/sample-audio.ts'),
      resolveRequest,
    };
    resolver.resolveRequest(context, '@/di/local-app', 'ios');
    expect(resolveRequest).toHaveBeenLastCalledWith(
      context,
      path.join(projectRoot, 'src/di/local-app'),
      'ios',
    );
    resolver.resolveRequest(context, './local-app', 'android');
    expect(resolveRequest).toHaveBeenLastCalledWith(
      context,
      path.join(projectRoot, 'src/di/local-app'),
      'android',
    );
  },
);
