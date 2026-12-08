import { useState } from 'react';
import { Text } from '@/presentation/components/text';
import { PronunciationWordChips } from '@/presentation/features/pronunciation/feedback/word-chips';
import { pronunciationDetails } from '../../../../../test-utils/pronunciation';
import { findNative, press, render } from '../../../../../test-utils/render';
import { translate } from '@/locales/i18n';

test('selecting the second repeated word keeps a single selected offset and a separate unknown label', async () => {
  const details = pronunciationDetails();
  details.words.push({
    ...details.words[0],
    startUtf16: 6,
    endUtf16: 11,
    score: null,
    rawProbability: null,
    phones: [
      { ...details.words[0].phones[0], score: null, rawProbability: null },
    ],
  });
  function Entry() {
    const [selected, setSelected] = useState<number | null>(null);
    return (
      <PronunciationWordChips
        details={details}
        referenceText="Hello Hello."
        selected={selected}
        onSelect={setSelected}
      />
    );
  }
  const root = await render(<Entry />);
  expect(
    root.findAllByType(Text).map(node => node.props.children),
  ).not.toContain('.');
  expect(findNative(root, 'pronunciation.words')).toHaveLength(1);
  const first = () => findNative(root, 'pronunciation.word.0')[0];
  const second = () => findNative(root, 'pronunciation.word.1')[0];
  expect(second().props.accessibilityLabel).toContain(
    translate('pronunciation.band.unknown'),
  );
  await press(first());
  expect(first().props.accessibilityState.selected).toBe(true);
  await press(second());
  expect(first().props.accessibilityState.selected).toBe(false);
  expect(second().props.accessibilityState.selected).toBe(true);
});
