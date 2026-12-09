import { useEffect } from 'react';
import BottomSheet from '@gorhom/bottom-sheet';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { act } from 'react-test-renderer';

import { translate } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import { Header } from '@/presentation/components/header';
import { OverlayProvider } from '@/presentation/components/overlay-host';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import type { OverlayHandle } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { FormLayout } from '@/presentation/components/form-layout';
import { Input } from '@/presentation/components/input';
import { themes } from '@/styles/theme';
import { applyThemeMode } from '@/styles/unistyles';

import { findByRole, findNative, press, render } from '../test-utils/render';

type OverlayActions = ReturnType<typeof useOverlays>;

function CaptureActions({
  capture,
}: {
  capture: (actions: OverlayActions) => void;
}) {
  const actions = useOverlays();
  useEffect(() => capture(actions), [actions, capture]);
  return null;
}

async function mountOverlays() {
  let actions: OverlayActions | undefined;
  const root = await render(
    <>
      <OverlayProvider>
        <CaptureActions
          capture={next => {
            actions = next;
          }}
        />
      </OverlayProvider>
    </>,
  );
  if (actions === undefined) {
    throw new Error('Expected overlay actions to be available.');
  }
  return { root, actions };
}

test.each(['android', 'ios'] as const)(
  '%s modal and popup bound the form and fixed action above the keyboard without dismissing it on scroll',
  async platform => {
    const replacement = jest.replaceProperty(Platform, 'OS', platform);
    try {
      const { root, actions } = await mountOverlays();
      const content = (
        <FormLayout
          testID="qa.keyboard.form"
          footer={
            <Button
              t18n="common.save"
              onPress={() => {}}
              testID="qa.keyboard.save"
            />
          }
        >
          <Input
            labelKey="vocabulary.meaning"
            value=""
            onChangeText={() => {}}
            testID="qa.keyboard.meaning"
          />
        </FormLayout>
      );
      for (const kind of ['modal', 'popup'] as const) {
        await act(() => {
          if (kind === 'modal')
            actions.showModal(content, {
              scroll: false,
              contentPadding: false,
            });
          else
            actions.showPopup(content, {
              scroll: false,
              contentPadding: false,
            });
        });
        const keyboard = root.findByType(KeyboardAvoidingView);
        expect(keyboard.props.behavior).toBe(
          platform === 'android' ? 'height' : 'padding',
        );
        const scroller = keyboard.findByType(ScrollView);
        expect(scroller.props.keyboardDismissMode).toBe('none');
        expect(findNative(scroller, 'qa.keyboard.save')).toHaveLength(0);
        expect(findNative(keyboard, 'qa.keyboard.save')).toHaveLength(1);
      }
    } finally {
      replacement.restore();
    }
  },
);

test('shows a modal, replaces it with a popup and ignores an old dismiss handle', async () => {
  const { root, actions } = await mountOverlays();
  let first: OverlayHandle | undefined;
  await act(() => {
    first = actions.showModal(<Text t18n="home.welcome" />);
  });
  expect(findNative(root, 'app.modal.surface')).toHaveLength(1);

  await act(() => {
    actions.showPopup(
      ({ dismiss }) => (
        <Button
          t18n="common.dismiss"
          onPress={dismiss}
          testID="test.popup.close"
        />
      ),
      { titleKey: 'settings.title' },
    );
    first?.dismiss();
  });
  expect(findNative(root, 'app.modal.surface')).toHaveLength(0);
  expect(findNative(root, 'app.popup.surface')).toHaveLength(1);
  const popupScroll = root.findByType(ScrollView);
  expect(findNative(popupScroll, 'test.popup.close')).toHaveLength(1);
  expect(findNative(popupScroll, 'app.popup.dismiss')).toHaveLength(0);
  expect(findByRole(popupScroll, 'header')).toHaveLength(0);
  expect(findByRole(root, 'header')).toHaveLength(1);
  await press(findNative(root, 'test.popup.close')[0]);
  expect(findNative(root, 'app.popup.surface')).toHaveLength(0);
});

test('dismisses via the backdrop by default and respects the opt-out', async () => {
  const { root, actions } = await mountOverlays();
  const content = <Text t18n="settings.title" />;

  await act(() => {
    actions.showPopup(content);
  });
  await press(findNative(root, 'app.popup.backdrop')[0]);
  expect(findNative(root, 'app.popup.surface')).toHaveLength(0);

  await act(() => {
    actions.showPopup(content, { dismissOnBackdrop: false });
  });
  expect(findNative(root, 'app.popup.backdrop')).toHaveLength(0);
  await act(() => {
    root.findByType(Modal).props.onRequestClose();
  });
  expect(findNative(root, 'app.popup.surface')).toHaveLength(0);
});

test('passes snap points to Gorhom and clears the sheet when it closes', async () => {
  const { root, actions } = await mountOverlays();
  await act(() => {
    actions.showBottomSheet(
      <Text t18n="settings.title" testID="test.sheet.content" />,
      {
        snapPoints: ['50%', '90%'],
        screenHeaderHeight: 72,
        titleKey: 'settings.title',
        scroll: true,
      },
    );
  });

  const sheet = root.findByType(BottomSheet);
  expect(sheet.props.snapPoints).toEqual(['50%', '90%']);
  expect(sheet.props.enableDynamicSizing).toBe(false);
  expect(sheet.props.enablePanDownToClose).toBe(true);
  expect(sheet.props.accessible).toBe(false);
  expect(sheet.props.topInset).toBe(72 + themes.light.borderWidths.default);
  const scroll = root.findByType(ScrollView);
  expect(findNative(scroll, 'test.sheet.content')).toHaveLength(1);
  expect(findNative(scroll, 'app.sheet.dismiss')).toHaveLength(0);
  expect(findByRole(scroll, 'header')).toHaveLength(0);
  expect(findNative(root, 'app.sheet.dismiss')).toHaveLength(1);
  expect(findByRole(root, 'header')).toHaveLength(1);
  await act(() => {
    sheet.props.onClose();
  });
  expect(findNative(root, 'test.sheet.content')).toHaveLength(0);
});

test('shows a custom toast over a modal and expires only the toast', async () => {
  jest.useFakeTimers();
  try {
    const { root, actions } = await mountOverlays();
    await act(() => {
      actions.showModal(<Text t18n="settings.title" />);
      actions.showToast(
        <Text t18n="common.retry" testID="test.toast.content" />,
        { durationMs: 100 },
      );
    });
    expect(findNative(root, 'test.toast.content')).toHaveLength(1);
    await act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(findNative(root, 'test.toast.content')).toHaveLength(0);
    expect(findNative(root, 'app.modal.surface')).toHaveLength(1);
  } finally {
    jest.useRealTimers();
  }
});

test.each(['info', 'success', 'error'] as const)(
  '%s toast stays for 5 seconds then dismisses automatically',
  async tone => {
    jest.useFakeTimers();
    try {
      const { root, actions } = await mountOverlays();
      await act(() => {
        actions.showToast('common.retry', { tone });
      });
      await act(() => {
        jest.advanceTimersByTime(4999);
      });
      expect(findNative(root, 'app.feedback.message')).toHaveLength(1);
      await act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(findNative(root, 'app.feedback.message')).toHaveLength(0);
    } finally {
      jest.useRealTimers();
    }
  },
);

test('manual dismissal and replacement clear old toast deadlines', async () => {
  jest.useFakeTimers();
  try {
    const { root, actions } = await mountOverlays();
    await act(() => {
      actions.showToast('common.retry', { tone: 'error', durationMs: null });
    });
    await press(findNative(root, 'app.feedback.dismiss')[0]);
    expect(findNative(root, 'app.feedback.message')).toHaveLength(0);
    await act(() => {
      actions.showToast('common.retry', { tone: 'error' });
    });
    await act(() => {
      jest.advanceTimersByTime(4000);
    });
    await act(() => {
      actions.showToast('common.retry', { tone: 'success' });
    });
    await act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(findNative(root, 'app.feedback.message')).toHaveLength(1);
    await act(() => {
      jest.advanceTimersByTime(4000);
    });
    expect(findNative(root, 'app.feedback.message')).toHaveLength(0);
  } finally {
    jest.useRealTimers();
  }
});

test('leaves list screens unscrolled and exposes localized header actions', async () => {
  const onBack = jest.fn();
  const root = await render(
    <>
      <ScreenWrapper padding="none">
        <Header
          titleKey="settings.title"
          subtitleKey="settings.appearance"
          onBack={onBack}
          testID="test.header"
        />
      </ScreenWrapper>
      <ScreenWrapper scroll>
        <Text t18n="home.welcome" />
      </ScreenWrapper>
    </>,
  );

  expect(root.findAllByType(ScrollView)).toHaveLength(1);
  const [back] = findNative(root, 'test.header.back');
  expect(back.props.accessibilityLabel).toBe(translate('common.back'));
  await press(back);
  expect(onBack).toHaveBeenCalledTimes(1);
});

test('đổi màu popup và bottom sheet đang mở theo theme Unistyles', async () => {
  const { root, actions } = await mountOverlays();
  const content = <Text t18n="home.welcome" />;
  await act(() => {
    actions.showPopup(content);
  });
  const [popup] = findNative(root, 'app.popup.surface');
  expect(StyleSheet.flatten(popup.props.style).backgroundColor).toBe(
    themes.light.colors.bg.surface,
  );
  await act(() => applyThemeMode('dark'));
  expect(StyleSheet.flatten(popup.props.style).backgroundColor).toBe(
    themes.dark.colors.bg.surface,
  );

  await act(() => {
    actions.showBottomSheet(content);
  });
  const sheet = root.findByType(BottomSheet);
  expect(sheet.props.backgroundStyle.backgroundColor).toBe(
    themes.dark.colors.bg.surface,
  );
  await act(() => applyThemeMode('light'));
  expect(sheet.props.backgroundStyle.backgroundColor).toBe(
    themes.light.colors.bg.surface,
  );
  expect(sheet.props.handleIndicatorStyle.backgroundColor).toBe(
    themes.light.colors.border.control,
  );
});
