import { AppState, Modal } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findNative,
  findByRole,
  press,
  render,
} from '../../../../../test-utils/render';
import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import { bundledPlacement } from '@/data/repositories/learning/catalog';
const mockConnection = openTestDatabase();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
afterAll(() => mockConnection.close());
const listeners = new Set<(state: AppStateStatus) => void>();
beforeEach(() => {
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    writable: true,
    value: 'active',
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, handler) => {
    listeners.add(handler);
    return {
      remove: () => {
        listeners.delete(handler);
      },
    };
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  listeners.clear();
});
async function state(next: AppStateStatus) {
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    writable: true,
    value: next,
  });
  await act(async () => {
    listeners.forEach(listener => listener(next));
  });
}
async function settle() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 30));
  });
}
test('Home → self-select without network/test; placement warns, times, voids on background and accepts a valid new attempt only after confirmation', async () => {
  await expect(localApp.learningCatalog()).resolves.toHaveProperty('lessons');
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(
    findByRole(root, 'button').find(
      b => b.props.accessibilityLabel === translate('learning.levelTitle'),
    )!,
  );
  await press(findNative(root, 'learning.level.B1')[0]);
  await press(findNative(root, 'learning.level.save')[0]);
  await settle();
  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  const repo = localApp.placement({
    ownerId: workspace.value.profile.id,
    languageProfileId: workspace.value.languageProfile.id,
  });
  expect((await repo.level())?.level).toBe('B1');
  expect(
    findByRole(root, 'button').map(b => b.props.accessibilityLabel),
  ).toContain(translate('learning.changeLevel'));
  await press(
    findByRole(root, 'button').find(
      b => b.props.accessibilityLabel === translate('learning.changeLevel'),
    )!,
  );
  await press(findNative(root, 'learning.level.test')[0]);
  expect(
    root.findAll(
      n =>
        typeof n.type === 'string' &&
        n.props.children === translate('learning.foregroundWarning'),
    ).length,
  ).toBeGreaterThan(0);
  await press(findNative(root, 'placement.start')[0]);
  expect(findNative(root, 'placement.timer')[0].props.children).toContain(
    '00:00',
  );
  const bank = await bundledPlacement();
  await press(
    findNative(root, `learning.option.${bank.questions[0].correctOptionId}`)[0],
  );
  await state('background');
  await state('active');
  expect(findNative(root, 'placement.result')).toHaveLength(0);
  expect(findNative(root, 'placement.submit')).toHaveLength(0);
  expect((await repo.history())[0].result).toBeNull();
  expect((await repo.level())?.level).toBe('B1');
  await press(
    findByRole(root, 'button').find(
      b => b.props.accessibilityLabel === translate('learning.retake'),
    )!,
  );
  for (let i = 0; i < 25; i++) {
    await press(
      findNative(
        root,
        `learning.option.${bank.questions[i].correctOptionId}`,
      )[0],
    );
    if (i < 24)
      await press(
        findByRole(root, 'button').find(
          b => b.props.accessibilityLabel === translate('learning.next'),
        )!,
      );
  }
  expect(findNative(root, 'placement.result')).toHaveLength(0);
  await press(findNative(root, 'placement.submit')[0]);
  const confirmation = root.findByType(Modal);
  await press(
    findByRole(confirmation, 'button').find(
      b => b.props.accessibilityLabel === translate('learning.submit'),
    )!,
  );
  expect(findNative(root, 'placement.result')[0].props.children).toBe('C1');
  expect((await repo.level())?.level).toBe('B1');
  await press(findNative(root, 'placement.accept')[0]);
  expect((await repo.level())?.level).toBe('C1');
});
