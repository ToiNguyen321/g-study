import { StyleSheet } from 'react-native';

import { translate } from '@/locales/i18n';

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

afterAll(() => mockConnection.close());

describe('[Home] Study entry points', () => {
  it('offers one practice entry before the first reading and resumes the saved sentence after studying', async () => {
    const root = await render(<App />);
    const skip = findNative(root, 'onboarding.skip')[0];
    expect(skip.props.accessibilityRole).toBe('button');
    expect(skip.props.accessibilityLabel).toBe(translate('onboarding.skip'));
    expect(
      StyleSheet.flatten(skip.props.style)?.minHeight,
    ).toBeGreaterThanOrEqual(48);
    await press(skip);

    expect(findNative(root, 'today.sample')).toHaveLength(1);
    const [importButton] = findNative(root, 'today.import');
    expect(
      StyleSheet.flatten(importButton.props.style)?.borderWidth,
    ).toBeGreaterThan(0);
    expect(findNative(root, 'today.due.value')[0].props.children).toBe('0');
    expect(findNative(root, 'today.quick.translation')).toHaveLength(0);
    expect(findNative(root, 'today.quick.listening')).toHaveLength(0);
    expect(findNative(root, 'today.quick.speaking')).toHaveLength(0);

    await press(findNative(root, 'today.quick.chooseReading')[0]);
    expect(findNative(root, 'practice.empty')).toHaveLength(1);

    const homeTab = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('home.title'),
    );
    expect(homeTab).toBeDefined();
    await press(homeTab!);

    await press(findNative(root, 'today.sample')[0]);
    await press(findNative(root, 'reader.sentence.1')[0]);
    expect(
      findNative(root, 'reader.sentence.1')[0].props.accessibilityState
        .selected,
    ).toBe(true);
    await press(findNative(root, 'reader.header.back')[0]);

    expect(findNative(root, 'today.quick.chooseReading')).toHaveLength(0);
    expect(findNative(root, 'today.quick.translation')).toHaveLength(1);
    expect(findNative(root, 'today.quick.review')).toHaveLength(1);
    await press(findNative(root, 'today.resume')[0]);
    expect(
      findNative(root, 'reader.sentence.1')[0].props.accessibilityState
        .selected,
    ).toBe(true);
  });
});
