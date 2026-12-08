import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StyleSheet, TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Divider } from '@/presentation/components/divider';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import {
  FeedbackProvider,
  useFeedback,
} from '@/presentation/components/feedback';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Input } from '@/presentation/components/input';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { SizedBox } from '@/presentation/components/sized-box';
import { Text } from '@/presentation/components/text';
import { SettingsScreen } from '@/presentation/screens/settings';
import { themes } from '@/styles/theme';
import { applyThemeMode } from '@/styles/unistyles';

import { findByRole, findNative, press, render } from '../test-utils/render';

const SettingsStack = createNativeStackNavigator();

test('applies dark theme tokens and keeps decorative primitives out of accessibility focus', async () => {
  applyThemeMode('dark');
  const root = await render(
    <>
      <Header titleKey="settings.title" />
      <ScreenWrapper scroll={false} testID="test.screen">
        <Card testID="test.card">
          <Block gap="sm" testID="test.block">
            <Text t18n="home.welcome" variant="heading" testID="test.title" />
            <SizedBox height="md" testID="test.space" />
            <Divider testID="test.divider" />
            <Icon name="add" testID="test.icon" />
          </Block>
        </Card>
      </ScreenWrapper>
      <NavigationContainer>
        <SettingsStack.Navigator screenOptions={{ headerShown: false }}>
          <SettingsStack.Screen name="Settings" component={SettingsScreen} />
        </SettingsStack.Navigator>
      </NavigationContainer>
    </>,
  );

  const [title] = findNative(root, 'test.title');
  expect(title.props.children).toBe(translate('home.welcome'));
  expect(StyleSheet.flatten(title.props.style).color).toBe(
    themes.dark.colors.text.primary,
  );
  const headerTitle = root
    .findAllByProps({ accessibilityRole: 'header' })
    .find(node => node.props.children === translate('settings.title'));
  expect(headerTitle?.props.numberOfLines).toBe(1);
  expect(StyleSheet.flatten(headerTitle?.props.style).fontSize).toBe(
    themes.dark.typography.headerTitle.fontSize,
  );
  const [card] = findNative(root, 'test.card');
  expect(StyleSheet.flatten(card.props.style).backgroundColor).toBe(
    themes.dark.colors.bg.surface,
  );
  const [block] = findNative(root, 'test.block');
  expect(StyleSheet.flatten(block.props.style).gap).toBe(
    themes.dark.spacing.sm,
  );
  const [space] = findNative(root, 'test.space');
  expect(StyleSheet.flatten(space.props.style).height).toBe(
    themes.dark.spacing.md,
  );
  for (const id of ['test.space', 'test.divider', 'test.icon']) {
    expect(findNative(root, id)[0].props.accessible).toBe(false);
  }
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.children === translate('settings.appearance.systemDark'),
    ),
  ).toHaveLength(1);
});

test('guards disabled and loading buttons, and labels icon-only actions', async () => {
  const onPress = jest.fn();
  const root = await render(
    <>
      <Button t18n="common.retry" onPress={onPress} />
      <Button t18n="common.retry" onPress={onPress} disabled />
      <Button t18n="common.retry" onPress={onPress} loading />
      <IconButton icon="close" labelKey="common.dismiss" onPress={onPress} />
    </>,
  );

  const [enabled, disabled, busy, icon] = findByRole(root, 'button');
  expect(busy.props.accessibilityState).toEqual({ busy: true, disabled: true });
  expect(icon.props.accessibilityLabel).toBe(translate('common.dismiss'));
  await press(disabled);
  await press(busy);
  expect(onPress).not.toHaveBeenCalled();
  await press(enabled);
  await press(icon);
  expect(onPress).toHaveBeenCalledTimes(2);
});

test('forwards controlled input changes and exposes localized input errors', async () => {
  const changeText = jest.fn();
  const root = await render(
    <>
      <Input
        labelKey="settings.title"
        errorKey="common.retry"
        value="GStudy"
        onChangeText={changeText}
      />
      <Input
        labelKey="settings.title"
        value="GStudy"
        onChangeText={changeText}
        disabled
      />
    </>,
  );

  const [input, disabled] = root.findAllByType(TextInput);
  expect(input.props.value).toBe('GStudy');
  expect(input.props.accessibilityHint).toBe(translate('common.retry'));
  expect(disabled.props.editable).toBe(false);
  expect(disabled.props.onChangeText).toBeUndefined();
  await act(() => input.props.onChangeText('GStudy 2'));
  expect(changeText).toHaveBeenCalledWith('GStudy 2');
});

test('exposes loading state and dispatches recovery actions', async () => {
  const retry = jest.fn();
  const root = await render(
    <>
      <Loading testID="test.loading" />
      <EmptyState titleKey="settings.title" testID="test.empty" />
      <ErrorState titleKey="settings.title" onRetry={retry} />
    </>,
  );

  expect(
    findNative(root, 'test.loading')[0].props.accessibilityState.busy,
  ).toBe(true);
  expect(findNative(root, 'test.empty')).toHaveLength(1);
  const [action] = findByRole(root, 'button');
  expect(action.props.accessibilityLabel).toBe(translate('common.retry'));
  await press(action);
  expect(retry).toHaveBeenCalledTimes(1);
});

function FeedbackActions() {
  const { show } = useFeedback();
  return (
    <>
      <Button
        t18n="settings.title"
        onPress={() => show({ messageKey: 'settings.title' })}
      />
      <Button
        t18n="common.retry"
        onPress={() => show({ messageKey: 'common.retry', tone: 'error' })}
      />
    </>
  );
}

test('replaces feedback, expires every tone after 5 seconds, and permits early dismissal', async () => {
  jest.useFakeTimers();
  try {
    const root = await render(
      <>
        <FeedbackProvider>
          <FeedbackActions />
        </FeedbackProvider>
      </>,
    );

    const [showInfo, showError] = findByRole(root, 'button');
    await press(showInfo);
    expect(findNative(root, 'app.feedback.message')).toHaveLength(1);
    await act(() => jest.runOnlyPendingTimers());
    expect(findNative(root, 'app.feedback.message')).toHaveLength(0);

    await press(showInfo);
    await press(showError);
    await act(() => jest.advanceTimersByTime(4999));
    expect(findNative(root, 'app.feedback.message')).toHaveLength(1);
    const [dismiss] = findNative(root, 'app.feedback.dismiss');
    expect(dismiss.props.accessibilityLabel).toBe(translate('common.dismiss'));
    await press(dismiss);
    expect(findNative(root, 'app.feedback.message')).toHaveLength(0);
    await press(showError);
    await act(() => jest.advanceTimersByTime(5000));
    expect(findNative(root, 'app.feedback.message')).toHaveLength(0);
  } finally {
    jest.useRealTimers();
  }
});
