import { TextInput } from 'react-native';
import { act } from 'react-test-renderer';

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

describe('[Practice] Mode cards availability and navigation', () => {
  it('disables segment modes when empty and enables them once a material exists', async () => {
    const root = await render(<App />);
    const enter = async (testID: string, value: string) => {
      const input = root
        .findAllByType(TextInput)
        .find(node => node.props.testID === testID);
      expect(input).toBeDefined();
      await act(async () => input?.props.onChangeText(value));
    };

    const practiceTab = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('practice.title'),
    );
    await press(practiceTab!);
    expect(
      findNative(root, 'practice.mode.translation')[0].props.accessibilityState
        .disabled,
    ).toBe(true);
    expect(
      findNative(root, 'practice.mode.review')[0].props.accessibilityState
        .disabled,
    ).toBe(false);

    // Create a material via Library and return to Practice.
    const libraryTab = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('library.title'),
    );
    await press(libraryTab!);
    await press(findNative(root, 'library.button.add')[0]);
    await enter('library.editor.input.title', 'Practice Hub');
    await enter('library.editor.input.source', 'One sentence.');
    await press(findNative(root, 'library.editor.save')[0]);
    await press(findNative(root, 'library.preview.done')[0]);

    await press(practiceTab!);
    expect(
      findNative(root, 'practice.mode.translation')[0].props.accessibilityState
        .disabled,
    ).toBe(false);
    await press(findNative(root, 'practice.mode.review')[0]);
    expect(findNative(root, 'review.header.back')).toHaveLength(1);
    await press(findNative(root, 'review.header.back')[0]);

    await press(findNative(root, 'practice.mistakes')[0]);
    expect(findNative(root, 'mistakes.screen.root')).toHaveLength(1);
  });
});
