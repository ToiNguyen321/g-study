const uiKits = [
  '@gluestack-ui',
  '@rneui',
  '@tamagui',
  '@ui-kitten',
  'native-base',
  'react-native-elements',
  'react-native-paper',
  'tamagui',
];
const uiKitPatterns = uiKits.flatMap(name => [name, `${name}/**`]);
const uiKitMessage =
  'Use the internal components in src/presentation/components.';

module.exports = {
  root: true,
  extends: '@react-native',
  ignorePatterns: ['ios/build/', 'android/build/', 'android/app/build/'],
  rules: {
    'no-restricted-imports': [
      'error',
      { patterns: [{ group: uiKitPatterns, message: uiKitMessage }] },
    ],
    'no-restricted-modules': ['error', { patterns: uiKitPatterns }],
    'no-restricted-syntax': [
      'error',
      {
        selector: `ImportExpression[source.value=/^(?:${uiKits.join(
          '|',
        )})(?:$|\\x2F)/]`,
        message: uiKitMessage,
      },
    ],
  },
};
