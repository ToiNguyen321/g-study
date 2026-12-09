import { AppState } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';

import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';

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

const originalState = AppState.currentState;
beforeEach(() => {
  AppState.currentState = 'active';
});
afterEach(() => {
  AppState.currentState = originalState;
});
afterAll(() => mockConnection.close());

function button(root: ReactTestInstance, key: TranslationKey) {
  const item = findByRole(root, 'button').find(
    node => node.props.accessibilityLabel === translate(key),
  );
  if (!item) throw new Error(`Missing button: ${key}`);
  return item;
}

test('the reading quiz reveals correct, wrong and unanswered choices only after submission', async () => {
  const lesson = (await localApp.learningCatalog()).lessons.find(
    item => item.id === 'a1-01',
  )!;
  const [right, wrong, omitted] = lesson.quiz;
  const wrongOption = wrong.options.find(
    item => item.id !== wrong.correctOptionId,
  )!;
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  const library = findByRole(root, 'tab').find(
    node => node.props.accessibilityLabel === translate('library.title'),
  )!;
  await press(library);
  await press(findNative(root, 'library.discover')[0]);
  await press(findNative(root, 'catalog.folder.level.A1')[0]);
  await press(findNative(root, `learning.lesson.${lesson.id}`)[0]);
  await press(findNative(root, 'learning.startLesson')[0]);
  await press(findNative(root, 'learning.reader.quiz')[0]);
  await press(findNative(root, 'learning.quiz.start')[0]);

  await press(findNative(root, `learning.option.${right.correctOptionId}`)[0]);
  await press(findNative(root, `learning.option.${wrongOption.id}`)[0]);
  expect(findNative(root, `learning.review.status.${right.id}`)).toHaveLength(
    0,
  );
  expect(
    findNative(root, `learning.review.option.${wrong.correctOptionId}`),
  ).toHaveLength(0);
  await press(findNative(root, 'learning.quiz.submit')[0]);
  expect(findNative(root, 'learning.quiz.score')).toHaveLength(0);

  await press(button(root, 'learning.submit'));

  expect(findNative(root, 'learning.quiz.score')[0].props.children).toBe('1/3');
  const status = (id: string) =>
    findNative(root, `learning.review.status.${id}`)[0].props.children;
  expect(status(right.id)).toBe(translate('learning.answerStatus.correct'));
  expect(status(wrong.id)).toBe(translate('learning.answerStatus.incorrect'));
  expect(status(omitted.id)).toBe(
    translate('learning.answerStatus.unanswered'),
  );

  const label = (id: string) =>
    findNative(root, `learning.review.option.${id}`)[0].props
      .accessibilityLabel;
  expect(label(wrongOption.id)).toContain(
    translate('learning.answerStatus.yourChoice'),
  );
  expect(label(wrongOption.id)).toContain(
    translate('learning.answerStatus.incorrect'),
  );
  expect(label(wrong.correctOptionId)).toContain(
    translate('learning.correctAnswer'),
  );
  expect(label(omitted.correctOptionId)).toContain(
    translate('learning.correctAnswer'),
  );
  expect(findNative(root, `learning.option.${wrongOption.id}`)).toHaveLength(0);
});
