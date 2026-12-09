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

describe('[Library] Screen layout and card interactions', () => {
  it('supports empty CTA, card press to Reader, independent action menu, and search clearing', async () => {
    const root = await render(<App />);
    const skip = findNative(root, 'onboarding.skip')[0];
    if (skip) await press(skip);
    const enter = async (testID: string, value: string) => {
      const input = root
        .findAllByType(TextInput)
        .find(node => node.props.testID === testID);
      expect(input).toBeDefined();
      await act(async () => input?.props.onChangeText(value));
    };

    const libraryTab = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('library.title'),
    );
    expect(libraryTab).toBeDefined();
    await press(libraryTab!);

    expect(
      findNative(root, 'library.personal')[0].props.accessibilityState.selected,
    ).toBe(true);
    expect(findNative(root, 'library.resultCount')).toHaveLength(1);
    // Empty active state provides direct CTA to add first material.
    expect(findNative(root, 'library.empty')).toHaveLength(1);
    await press(findNative(root, 'library.empty.add')[0]);
    await enter('library.editor.input.title', 'Clean Library UI');
    await enter(
      'library.editor.input.source',
      'First sentence. Second sentence.',
    );
    await enter('library.editor.input.tags', 'reading, ui');
    await press(findNative(root, 'library.editor.save')[0]);
    await press(findNative(root, 'library.preview.done')[0]);

    // Trailing overflow menu opens action sheet without triggering Reader navigation.
    const menuButtons = findByRole(root, 'button').filter(
      node =>
        node.props.accessibilityLabel === translate('library.moreActions'),
    );
    expect(menuButtons).toHaveLength(1);
    await press(menuButtons[0]);
    expect(findNative(root, 'reader.screen.root')).toHaveLength(0);
    expect(
      findByRole(root, 'button').some(
        node => node.props.accessibilityLabel === translate('library.edit'),
      ),
    ).toBe(true);
    await press(findNative(root, 'app.sheet.dismiss')[0]);

    // Search shows clear button and filtered empty CTA resets search.
    expect(findNative(root, 'library.button.clearSearch')).toHaveLength(0);
    jest.useFakeTimers();
    await enter('library.input.search', 'nonexistent draft');
    await act(async () => jest.advanceTimersByTime(250));
    expect(findNative(root, 'library.empty')).toHaveLength(0);
    await enter('library.input.search', 'nonexistent-query');
    await act(async () => jest.advanceTimersByTime(299));
    expect(findNative(root, 'library.empty')).toHaveLength(0);
    await act(async () => jest.advanceTimersByTime(1));
    jest.useRealTimers();
    expect(findNative(root, 'library.button.clearSearch')).toHaveLength(1);
    expect(findNative(root, 'library.empty')).toHaveLength(1);
    await press(findNative(root, 'library.button.clearSearchEmpty')[0]);
    expect(findNative(root, 'library.button.clearSearch')).toHaveLength(0);

    // Tapping the card itself opens Reader directly.
    const readCard = findByRole(root, 'button').find(
      node =>
        typeof node.props.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.includes('Clean Library UI'),
    );
    expect(readCard).toBeDefined();
    await press(readCard!);
    expect(findNative(root, 'reader.screen.root')).toHaveLength(1);
    await press(findNative(root, 'reader.header.back')[0]);

    // Archived filter shows archived empty state without add CTA.
    await press(findNative(root, 'library.filter.archived')[0]);
    expect(findNative(root, 'library.empty')).toHaveLength(1);
    expect(findNative(root, 'library.empty.add')).toHaveLength(0);
    expect(
      findNative(root, 'library.filter.archived')[0].props.accessibilityState
        .selected,
    ).toBe(true);
    expect(
      findNative(root, 'library.filter.active')[0].props.accessibilityState
        .selected,
    ).toBe(false);
    await press(findNative(root, 'library.filter.active')[0]);
    expect(
      findNative(root, 'library.filter.active')[0].props.accessibilityState
        .selected,
    ).toBe(true);
    expect(findNative(root, 'library.empty')).toHaveLength(0);
  });
});
