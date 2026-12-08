import { translate } from '@/locales/i18n';

import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findByRole,
  findNative,
  press,
  render,
  skipOnboarding,
} from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));

afterAll(() => mockConnection.close());

describe('[Mistakes] Filters and segmented status toggle', () => {
  it('switches status segments and opens type/source filters', async () => {
    const root = await render(<App />);
    await skipOnboarding(root);

    const vocabTab = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('vocabulary.title'),
    );
    await press(vocabTab!);
    await press(findNative(root, 'vocabulary.actions')[0]);
    await press(findNative(root, 'vocabulary.mistakes')[0]);
    expect(findNative(root, 'mistakes.screen.root')).toHaveLength(1);

    expect(
      findNative(root, 'mistakes.status.open')[0].props.accessibilityState
        .selected,
    ).toBe(true);
    await press(findNative(root, 'mistakes.status.resolved')[0]);
    expect(
      findNative(root, 'mistakes.status.resolved')[0].props.accessibilityState
        .selected,
    ).toBe(true);
    expect(findNative(root, 'mistakes.empty')).toHaveLength(1);

    await press(findNative(root, 'mistakes.filter.type')[0]);
    await press(findNative(root, 'mistakes.filter.type.grammar')[0]);
    await press(findNative(root, 'mistakes.filter.source')[0]);
    await press(findNative(root, 'mistakes.filter.source.translation')[0]);
    expect(findNative(root, 'mistakes.empty')).toHaveLength(1);
  });
});
