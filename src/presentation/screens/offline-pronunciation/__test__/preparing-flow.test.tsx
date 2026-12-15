import mockEngineLock from '@/assets/pronunciation/engine-lock.json';
import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { render, findNative, press } from '../../../../../test-utils/render';
import { translate } from '@/locales/i18n';

const mockConnection = openTestDatabase();
const mockScore = jest.fn();
const mockReadFrontend = jest.fn();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyPronunciation', () => ({
  status: async () =>
    JSON.stringify({
      supported: true,
      engineVersion: 'pronunciada-' + mockEngineLock.revision,
    }),
  score: () => mockScore(),
  readFrontend: () => mockReadFrontend(),
  close: async () => {},
  createJobId: async () => '00000000-0000-4000-8000-000000000001',
  validatePack: async () => {},
}));
// Keep coverage for a build with no published catalog, independent of production catalog updates.
jest.mock('@/infrastructure/offline-ai/pronunciation-models', () => {
  const actual = jest.requireActual<
    typeof import('@/infrastructure/offline-ai/pronunciation-models')
  >('@/infrastructure/offline-ai/pronunciation-models');
  return {
    ...actual,
    pronunciationModels: actual.createPronunciationModels([], false),
  };
});
afterAll(() => mockConnection.close());

test('Settings opens preparing pronunciation resources without offering a fake download or loading a recording', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.pronunciation.offline')[0]);
  expect(findNative(root, 'pronunciation.models')).toHaveLength(1);
  expect(findNative(root, 'pronunciation.preparing')[0].props.children).toBe(
    translate('pronunciation.error.packPreparing'),
  );
  expect(findNative(root, 'pronunciation.download')).toHaveLength(0);
  expect(mockScore).not.toHaveBeenCalled();
  expect(mockReadFrontend).not.toHaveBeenCalled();
});
