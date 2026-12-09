import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';

import { Button } from '@/presentation/components/button';
import { FormLayout } from '@/presentation/components/form-layout';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { findNative, press, render } from '../test-utils/render';

test('form actions remain outside scrolling fields and dispatch the caller action', async () => {
  const save = jest.fn();
  const root = await render(
    <FormLayout
      testID="qa.form"
      footer={<Button t18n="common.save" onPress={save} testID="qa.save" />}
    >
      <Text>Form content</Text>
    </FormLayout>,
  );
  const [content] = root.findAllByType(ScrollView);
  expect(content.props.keyboardDismissMode).toBe('none');
  expect(content.props.keyboardShouldPersistTaps).toBe('handled');
  // Padding belongs to fields, leaving the viewport/indicator at the outer edge.
  expect(StyleSheet.flatten(content.props.style).padding).toBeUndefined();
  expect(
    StyleSheet.flatten(content.props.contentContainerStyle).padding,
  ).toBeGreaterThan(0);
  expect(findNative(content, 'qa.save')).toHaveLength(0);
  const [footer] = findNative(root, 'qa.form.footer');
  const [button] = findNative(footer, 'qa.save');
  await press(button);
  expect(save).toHaveBeenCalledTimes(1);
});

test('screen footer is outside the scroll viewport and inside iOS keyboard avoidance', async () => {
  const root = await render(
    <ScreenWrapper
      scroll
      keyboardAware
      testID="qa.screen"
      footer={<Text testID="qa.action">Action</Text>}
    >
      <Text>Scrollable content</Text>
    </ScreenWrapper>,
  );
  const [content] = root.findAllByType(ScrollView);
  expect(findNative(content, 'qa.action')).toHaveLength(0);
  const [footer] = findNative(root, 'qa.screen.footer');
  expect(findNative(footer, 'qa.action')).toHaveLength(1);
  if (Platform.OS === 'ios') {
    const [keyboard] = root.findAllByType(KeyboardAvoidingView);
    expect(findNative(keyboard, 'qa.screen.footer')).toHaveLength(1);
  }
});

test('a screen can opt into Android height avoidance with its measured header offset, keeping the fixed action inside', async () => {
  const replacement = jest.replaceProperty(Platform, 'OS', 'android');
  try {
    const root = await render(
      <ScreenWrapper
        scroll
        keyboardAware
        keyboardAvoidingBehavior="height"
        keyboardVerticalOffset={80}
        testID="qa.android.screen"
        footer={<Text testID="qa.android.action">Action</Text>}
      >
        <Text>Form</Text>
      </ScreenWrapper>,
    );
    const keyboard = root.findByType(KeyboardAvoidingView);
    expect(keyboard.props.behavior).toBe('height');
    expect(keyboard.props.keyboardVerticalOffset).toBe(80);
    expect(findNative(keyboard, 'qa.android.action')).toHaveLength(1);
    expect(
      findNative(keyboard.findByType(ScrollView), 'qa.android.action'),
    ).toHaveLength(0);
  } finally {
    replacement.restore();
  }
});
