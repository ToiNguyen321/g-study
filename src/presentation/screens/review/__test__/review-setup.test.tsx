import {
  AccessibilityInfo,
  ScrollView,
  StyleSheet,
  TextInput,
} from 'react-native';
import type { ViewStyle } from 'react-native';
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

describe('[Review] Total flashcards fallback and inline article decks', () => {
  it('shows card counts on Vocabulary and offers 1-tap free practice and inline decks when due is 0', async () => {
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);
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

    // Create a material and save a word from Reader so an inline article deck exists.
    const libraryTab = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('library.title'),
    );
    await press(libraryTab!);
    await press(findNative(root, 'library.button.add')[0]);
    await enter('library.editor.input.title', 'Character Building');
    await enter('library.editor.input.source', 'Resilience matters daily.');
    await press(findNative(root, 'library.editor.save')[0]);
    await press(findNative(root, 'library.preview.read')[0]);

    await press(findNative(root, 'reader.select')[0]);
    await press(findNative(root, 'reader.annotation.word.0')[0]);
    await press(findNative(root, 'reader.annotation.vocabulary')[0]);
    await enter('vocabulary.editor.meaning', 'khả năng phục hồi');
    await press(findNative(root, 'vocabulary.editor.save')[0]);
    await press(findNative(root, 'reader.header.back')[0]);

    // On Vocabulary tab, StudyBar shows 1 due / 1 total and opens Total Flashcards.
    const vocabTab = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('vocabulary.title'),
    );
    await press(vocabTab!);
    const studyBar = findNative(root, 'vocabulary.studyList')[0];
    expect(studyBar.props.accessibilityLabel).toContain(
      `1 ${translate('review.stats.due')} · 1 ${translate('review.cardCount')}`,
    );

    // Review the only due card in scheduled mode so 0 due cards remain today.
    // Completion goes straight to Result with Undo available and finishes cleanly in 1 tap.
    await press(studyBar);
    expect(findNative(root, 'review.mode.scheduled')[0]).toBeDefined();
    expect(findNative(root, 'review.mode.practice')[0]).toBeDefined();
    await press(findNative(root, 'review.deck.open')[0]);
    const [deckPopup] = findNative(root, 'app.popup.surface');
    const layout = StyleSheet.flatten(deckPopup.props.style);
    expect(layout.height).toBe('80%');
    const [deckList] = deckPopup.findAllByType(ScrollView);
    expect(findNative(deckList, 'review.deck.tab.material')).toHaveLength(0);
    expect(findNative(deckList, 'app.popup.dismiss')).toHaveLength(0);
    await press(findNative(root, 'review.deck.tab.material')[0]);
    expect(
      findNative(root, 'review.deck.tab.material')[0].props.accessibilityState
        .selected,
    ).toBe(true);
    expect(findNative(root, 'review.deck.option.all')).toHaveLength(0);
    expect(findNative(root, 'app.popup.surface')[0]).toBe(deckPopup);
    expect(StyleSheet.flatten(deckPopup.props.style)).toEqual(layout);
    await press(findNative(root, 'review.deck.tab.topic')[0]);
    expect(StyleSheet.flatten(deckPopup.props.style)).toEqual(layout);
    await press(findNative(root, 'review.deck.tab.all')[0]);
    await press(findNative(root, 'review.deck.option.all')[0]);
    expect(findNative(root, 'app.popup.surface')).toHaveLength(0);
    await press(findNative(root, 'review.start')[0]);
    const initialProgress = findNative(root, 'review.progress')[0];
    expect(initialProgress.props.accessibilityValue).toEqual({
      min: 0,
      max: 1,
      now: 0,
    });
    const fill = findNative(root, 'review.progress.fill')[0];
    const fillStyles = fill.props.style as ViewStyle[];
    expect(StyleSheet.flatten(fillStyles[0])?.width).toBeUndefined();
    expect(fillStyles[1].width).toBeDefined();
    await press(findNative(root, 'review.rating.good')[0]);
    expect(findNative(root, 'review.showResult')).toHaveLength(0);
    expect(findNative(root, 'review.undo')).toHaveLength(1);
    await press(findNative(root, 'review.finish')[0]);

    // Back on Vocabulary, StudyBar reflects 0 due / 1 total.
    const updatedBar = findNative(root, 'vocabulary.studyList')[0];
    expect(updatedBar.props.accessibilityLabel).toContain(
      `0 ${translate('review.stats.due')} · 1 ${translate('review.cardCount')}`,
    );
    await press(updatedBar);

    // Total Flashcards shows non-zero total words/senses, inline article deck, and 1-tap Practice Now CTA.
    expect(findNative(root, 'review.noDueHint')).toHaveLength(1);
    expect(
      findByRole(root, 'button').some(
        node =>
          typeof node.props.testID === 'string' &&
          node.props.testID.startsWith('review.deck.inline.'),
      ),
    ).toBe(true);

    // Selecting inline article deck switches to practice mode with eligible cards.
    const inlineDeck = findByRole(root, 'button').find(
      node =>
        typeof node.props.testID === 'string' &&
        node.props.testID.startsWith('review.deck.inline.'),
    );
    await press(inlineDeck!);
    expect(findNative(root, 'review.eligible')[0].props.children).toContain(
      '1',
    );
    await press(findNative(root, 'review.scope.reset')[0]);

    // 1-tap Practice Now starts studying immediately even when scheduled due is 0.
    await press(findNative(root, 'review.startPractice')[0]);
    expect(findNative(root, 'review.card.term')[0].props.children).toBe(
      'Resilience',
    );

    // Dock controls: hint, flip to back, flip back, rate, and undo work cleanly.
    await press(findNative(root, 'review.hint.toggle')[0]);
    await press(findNative(root, 'review.reveal')[0]);
    expect(findNative(root, 'review.meaning')[0].props.children).toBe(
      'khả năng phục hồi',
    );
    expect(findNative(root, 'review.hint.toggle')).toHaveLength(0);
    await press(findNative(root, 'review.flip')[0]);
    expect(findNative(root, 'review.card.term')[0].props.children).toBe(
      'Resilience',
    );
    await press(findNative(root, 'review.rating.good')[0]);
    await press(findNative(root, 'review.undo')[0]);
    expect(findNative(root, 'review.card.term')[0].props.children).toBe(
      'Resilience',
    );
  });
});
