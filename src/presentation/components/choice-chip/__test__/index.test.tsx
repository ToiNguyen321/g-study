import { ChoiceChip } from '../index';
import { findNative, press, render } from '../../../../../test-utils/render';

test('a disabled selected choice keeps its full accessible label and cannot change the draft', async () => {
  const choose = jest.fn();
  const root = await render(
    <ChoiceChip
      label="Thành ngữ"
      selected
      disabled
      onPress={choose}
      testID="qa.choice"
    />,
  );
  const chip = findNative(root, 'qa.choice')[0];
  expect(chip.props.accessibilityLabel).toBe('Thành ngữ');
  expect(chip.props.accessibilityState).toMatchObject({
    selected: true,
    disabled: true,
  });
  await press(chip);
  expect(choose).not.toHaveBeenCalled();
});
