import { Modal, TextInput } from 'react-native';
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

describe('[Vocabulary] Screen layout and filters', () => {
  it('supports empty add CTA, search clear, card navigation, and Mistakes header shortcut', async () => {
    const root = await render(<App />);
    const onboardingSkip = findNative(root, 'onboarding.skip')[0];
    if (onboardingSkip) await press(onboardingSkip);
    const enter = async (testID: string, value: string) => {
      const input = root
        .findAllByType(TextInput)
        .find(node => node.props.testID === testID);
      expect(input).toBeDefined();
      await act(async () => input?.props.onChangeText(value));
    };

    const vocabTab = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('vocabulary.title'),
    );
    expect(vocabTab).toBeDefined();
    await press(vocabTab!);

    // Empty active state provides direct CTA to add first word.
    expect(findNative(root, 'vocabulary.empty')).toHaveLength(1);
    await press(findNative(root, 'vocabulary.empty.add')[0]);
    await enter('vocabulary.editor.term', 'resilient');
    await enter('vocabulary.editor.meaning', 'kiên cường');
    await press(findNative(root, 'vocabulary.editor.save')[0]);
    expect(findNative(root, 'vocabulary.open')).toHaveLength(1);

    // Search clear button appears when typing and clearFilters resets filtered empty state.
    expect(findNative(root, 'vocabulary.button.clearSearch')).toHaveLength(0);
    await enter('vocabulary.search', 'no-such-word');
    expect(findNative(root, 'vocabulary.button.clearSearch')).toHaveLength(1);
    expect(findNative(root, 'vocabulary.empty')).toHaveLength(1);
    await press(findNative(root, 'vocabulary.clearFilters')[0]);
    expect(findNative(root, 'vocabulary.button.clearSearch')).toHaveLength(0);
    expect(findNative(root, 'vocabulary.open')).toHaveLength(1);

    // Card press opens WordDetail, and header Mistakes action opens Mistake book.
    await press(findNative(root, 'vocabulary.open')[0]);
    expect(findNative(root, 'vocabulary.detail')).toHaveLength(1);
    await press(findNative(root, 'vocabulary.detail.header.back')[0]);

    await press(findNative(root, 'vocabulary.actions')[0]);
    await press(findNative(root, 'vocabulary.mistakes')[0]);
    expect(findNative(root, 'mistakes.screen.root')).toHaveLength(1);
  });

  it('closes cleanly without discard confirmation unless values actually changed', async () => {
    const root = await render(<App />);
    const onboardingSkip = findNative(root, 'onboarding.skip')[0];
    if (onboardingSkip) await press(onboardingSkip);
    const enter = async (testID: string, value: string) => {
      const input = root
        .findAllByType(TextInput)
        .find(node => node.props.testID === testID);
      expect(input).toBeDefined();
      await act(async () => input?.props.onChangeText(value));
    };

    const vocabTab = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('vocabulary.title'),
    );
    await press(vocabTab!);

    // Open editor, trigger no-op events (same chip + cleared input), and close: no prompt.
    await press(findNative(root, 'vocabulary.add')[0]);
    expect(findNative(root, 'vocabulary.editor')).toHaveLength(1);
    await press(findNative(root, 'vocabulary.editor.type.word')[0]);
    await enter('vocabulary.editor.term', 'temp');
    await enter('vocabulary.editor.term', '');
    await press(findNative(root, 'app.modal.dismiss')[0]);
    expect(findNative(root, 'vocabulary.editor.discard')).toHaveLength(0);
    expect(findNative(root, 'vocabulary.editor')).toHaveLength(0);

    // Non-empty unsaved changes do prompt on close.
    await press(findNative(root, 'vocabulary.add')[0]);
    const content = findNative(root, 'vocabulary.editor.content')[0];
    const footer = findNative(root, 'vocabulary.editor.footer')[0];
    expect(findNative(content, 'vocabulary.editor.save')).toHaveLength(0);
    expect(findNative(footer, 'vocabulary.editor.save')).toHaveLength(1);
    await enter('vocabulary.editor.term', 'unsaved');
    await press(findNative(root, 'app.modal.dismiss')[0]);
    expect(findNative(root, 'vocabulary.editor.discard')).toHaveLength(1);
    expect(findNative(content, 'vocabulary.editor.discard')).toHaveLength(0);
    expect(findNative(footer, 'vocabulary.editor.discard')).toHaveLength(0);
    expect(
      findNative(
        findNative(root, 'vocabulary.editor.confirm')[0],
        'vocabulary.editor.discard',
      ),
    ).toHaveLength(1);
    await press(findNative(root, 'vocabulary.editor.continue')[0]);
    expect(
      root
        .findAllByType(TextInput)
        .find(node => node.props.testID === 'vocabulary.editor.term')!.props
        .value,
    ).toBe('unsaved');
    expect(findNative(root, 'vocabulary.editor.confirm')).toHaveLength(0);
    await press(findNative(root, 'app.modal.dismiss')[0]);
    await press(findNative(root, 'vocabulary.editor.confirm.backdrop')[0]);
    expect(
      root
        .findAllByType(TextInput)
        .find(node => node.props.testID === 'vocabulary.editor.term')!.props
        .value,
    ).toBe('unsaved');
    await press(findNative(root, 'app.modal.dismiss')[0]);
    const confirmation = root
      .findAllByType(Modal)
      .filter(
        modal => findNative(modal, 'vocabulary.editor.confirm').length > 0,
      )
      .at(-1)!;
    await act(async () => confirmation.props.onRequestClose());
    expect(findNative(root, 'vocabulary.editor.confirm')).toHaveLength(0);
    expect(
      root
        .findAllByType(TextInput)
        .find(node => node.props.testID === 'vocabulary.editor.term')!.props
        .value,
    ).toBe('unsaved');
    await press(findNative(root, 'app.modal.dismiss')[0]);
    await press(findNative(root, 'vocabulary.editor.discard')[0]);
    expect(findNative(root, 'vocabulary.editor')).toHaveLength(0);
  });

  it('saves phonetic, part of speech, and expanded base form when creating a word', async () => {
    const root = await render(<App />);
    const onboardingSkip = findNative(root, 'onboarding.skip')[0];
    if (onboardingSkip) await press(onboardingSkip);
    const enter = async (testID: string, value: string) => {
      const input = root
        .findAllByType(TextInput)
        .find(node => node.props.testID === testID);
      expect(input).toBeDefined();
      await act(async () => input?.props.onChangeText(value));
    };

    const vocabTab = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('vocabulary.title'),
    );
    await press(vocabTab!);

    await press(findNative(root, 'vocabulary.add')[0]);
    expect(findNative(root, 'vocabulary.editor.phonetic')).toHaveLength(1);
    expect(findNative(root, 'vocabulary.editor.partOfSpeech')).toHaveLength(1);
    expect(findNative(root, 'vocabulary.editor.lemma')).toHaveLength(0);

    await enter('vocabulary.editor.term', 'ephemeral');
    await enter('vocabulary.editor.phonetic', '/ɪˈfem.ər.əl/');
    await enter('vocabulary.editor.partOfSpeech', 'adjective');
    await enter('vocabulary.editor.meaning', 'phù du');

    await press(findNative(root, 'vocabulary.editor.more')[0]);
    expect(findNative(root, 'vocabulary.editor.lemma')).toHaveLength(1);
    await enter('vocabulary.editor.lemma', 'ephemera');

    await press(findNative(root, 'vocabulary.editor.save')[0]);
    expect(findNative(root, 'vocabulary.editor')).toHaveLength(0);

    await enter('vocabulary.search', 'ephemeral');
    const cards = findNative(root, 'vocabulary.open');
    expect(cards).toHaveLength(1);
    await press(cards[0]);
    expect(findNative(root, 'vocabulary.detail')).toHaveLength(1);

    const persisted = (
      await mockConnection.database.execute(
        `SELECT lemma, phonetic, part_of_speech FROM vocabulary WHERE normalized_form = 'ephemeral' AND deleted_at IS NULL`,
      )
    ).rows[0];
    expect(persisted).toEqual({
      lemma: 'ephemera',
      phonetic: '/ɪˈfem.ər.əl/',
      part_of_speech: 'adjective',
    });

    const detailTexts = findNative(root, 'vocabulary.detail')[0]
      .findAll(node => node.children.some(child => typeof child === 'string'))
      .flatMap(node =>
        node.children.filter(
          (child): child is string => typeof child === 'string',
        ),
      )
      .join(' ');
    expect(detailTexts).toContain('/ɪˈfem.ər.əl/');
    expect(detailTexts).toContain('adjective');
    expect(detailTexts).toContain('ephemera');
  });
});
