import { PracticeResultScreen } from '..';
import { findNative, render } from '../../../../../test-utils/render';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn() }),
}));
jest.mock('../route-hook', () => ({
  usePracticeResultRoute: () => ({
    kind: { kind: 'right', value: 'translation' },
  }),
}));
jest.mock('../hook', () => ({
  usePracticeResultViewModel: () => ({
    direction: 'forward',
    result: {
      kind: 'right',
      value: {
        attempt: {
          id: 'submitted-attempt',
          referenceText: 'Keep going.',
          userAnswer: 'Tiếp tục.',
          sourceLanguage: 'en',
          targetLanguage: 'vi',
        },
        assessments: [],
      },
    },
  }),
}));
jest.mock('@/presentation/hooks/use-attempt-mistakes', () => ({
  useAttemptMistakes: () => ({}),
}));
// Keep the result's real sibling tree; isolate model downloads and self-check I/O.
jest.mock('@/presentation/features/offline-translation/preview', () => ({
  OfflineTranslationPreview: () => {
    const { View } = jest.requireActual('react-native');
    return <View testID="translation.reference.fixture" />;
  },
}));
jest.mock(
  '@/presentation/features/offline-language/translation-self-check',
  () => ({
    TranslationSelfCheck: () => {
      const { View } = jest.requireActual('react-native');
      return <View testID="translation.selfCheck.fixture" />;
    },
  }),
);

test('submitted translation renders both reference and self-check without duplicate keys', async () => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const root = await render(
      <PracticeResultScreen
        route={{ params: { attemptId: 'submitted-attempt' } }}
      />,
    );
    expect(findNative(root, 'translation.reference.fixture')).toHaveLength(1);
    expect(findNative(root, 'translation.selfCheck.fixture')).toHaveLength(1);
    expect(
      errors.mock.calls.filter(args =>
        args.some(value => /same key|unique.*key/i.test(String(value))),
      ),
    ).toEqual([]);
  } finally {
    errors.mockRestore();
  }
});
