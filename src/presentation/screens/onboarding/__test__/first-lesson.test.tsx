import App from '../../../../../App';
import { TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import { localApp } from '@/di/local-app';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { findNative, press, render } from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
afterAll(() => mockConnection.close());

test('sample failure can retry, completion opens the real Reader and restart does not replay onboarding', async () => {
  const root = await render(<App />);
  await press(findNative(root, 'onboarding.next')[0]);
  await press(findNative(root, 'onboarding.next')[0]);
  await press(findNative(root, 'onboarding.next')[0]);
  const sample = jest.spyOn(localApp, 'openSample').mockResolvedValueOnce({
    kind: 'left',
    error: { code: 'storage', cause: new Error('QA storage failure') },
  });
  try {
    await press(findNative(root, 'onboarding.try')[0]);
    expect(findNative(root, 'onboarding.resources.screen')).toHaveLength(1);
    expect(sample).not.toHaveBeenCalled();
    await press(findNative(root, 'onboarding.resources.continue')[0]);
    expect(findNative(root, 'onboarding.resources.screen')).toHaveLength(1);
    expect(
      findNative(root, 'onboarding.resources.continue')[0].props
        .accessibilityState.disabled,
    ).toBe(false);
    await press(findNative(root, 'onboarding.resources.continue')[0]);
    expect(findNative(root, 'onboarding.screen')).toHaveLength(0);
    expect(findNative(root, 'reader.screen.root')).toHaveLength(1);
    expect(findNative(root, 'reader.sampleGuide')).toHaveLength(1);
    // Follow the guide through real Reader selection and its existing save path.
    await press(findNative(root, 'reader.select')[0]);
    await press(findNative(root, 'reader.annotation.word.6')[0]);
    const note = root
      .findAllByType(TextInput)
      .find(node => node.props.testID === 'reader.annotation.note')!;
    await act(async () => note.props.onChangeText('buổi sáng'));
    await press(findNative(root, 'reader.annotation.save')[0]);
    const savedNotes = await mockConnection.database.execute(
      'SELECT note FROM annotations WHERE deleted_at IS NULL',
    );
    expect(savedNotes.rows.some(row => row.note === 'buổi sáng')).toBe(true);
    expect(sample).toHaveBeenCalledTimes(2);
    const settings = await mockConnection.database.execute(
      'SELECT onboarding_completed FROM app_settings',
    );
    expect(settings.rows[0].onboarding_completed).toBe(1);
    const materials = await mockConnection.database.execute(
      'SELECT count(*) AS count FROM materials',
    );
    expect(materials.rows[0].count).toBe(1);
    const restarted = await render(<App />);
    expect(findNative(restarted, 'onboarding.screen')).toHaveLength(0);
  } finally {
    sample.mockRestore();
  }
});
