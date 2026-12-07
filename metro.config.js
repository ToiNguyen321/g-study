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
      if (!context.dev && moduleName === '@/di/personal-gemini') {
        return context.resolveRequest(
          context,
          path.join(__dirname, 'src/di/personal-gemini.release'),
          platform,
        );
      }
      const target = moduleName.startsWith('@/')
        ? path.join(__dirname, 'src', moduleName.slice(2))
        : moduleName;

      return context.resolveRequest(context, target, platform);
    },
  },
};

module.exports = withUnistylesConfig(
  mergeConfig(getDefaultConfig(__dirname), config),
);
