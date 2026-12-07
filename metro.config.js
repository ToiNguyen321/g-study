const path = require('node:path');
const { withUnistylesConfig } = require('react-native-unistyles/metro');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  resolver: {
    resolveRequest(context, moduleName, platform) {
      // Keep the debug provider out of the production dependency graph.
      const target = moduleName.startsWith('@/')
        ? path.join(__dirname, 'src', moduleName.slice(2))
        : moduleName.startsWith('.')
        ? path.resolve(path.dirname(context.originModulePath), moduleName)
        : moduleName;
      const providerPath = path.join(__dirname, 'src/di/personal-gemini');
      if (
        !context.dev &&
        (target === providerPath || target === `${providerPath}.ts`)
      ) {
        return context.resolveRequest(
          context,
          path.join(__dirname, 'src/di/personal-gemini.release'),
          platform,
        );
      }
      return context.resolveRequest(context, target, platform);
    },
  },
};

module.exports = withUnistylesConfig(
  mergeConfig(getDefaultConfig(__dirname), config),
);
