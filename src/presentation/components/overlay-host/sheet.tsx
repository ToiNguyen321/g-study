import { useCallback, useMemo, useRef } from 'react';
import type { ComponentProps, ComponentRef } from 'react';
import { View } from 'react-native';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetHandle,
  BottomSheetScrollView,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { useUnistyles, withUnistyles } from 'react-native-unistyles';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedSafeAreaView } from '@/presentation/components/themed-safe-area-view';

import { translate } from '@/locales/i18n';

import { OverlayChrome } from './chrome';
import { renderContent, requestDialogClose } from './hook';
import type { DialogEntry } from './hook';
import { bottomSheetProps, styles } from './styles';

const ThemedBottomSheet = withUnistyles(BottomSheet, bottomSheetProps);

export function Sheet({
  entry,
}: {
  entry: Extract<DialogEntry, { kind: 'sheet' }>;
}) {
  const { content, handle, options } = entry;
  const insets = useSafeAreaInsets();
  const { theme } = useUnistyles();
  const topInset =
    insets.top +
    (options.screenHeaderHeight ?? theme.dimensions.headerHeight) +
    theme.borderWidths.default;
  const sheet = useRef<ComponentRef<typeof BottomSheet>>(null);
  const guarded = options.onRequestClose !== undefined;
  const dismissOnBackdrop = !guarded && (options.dismissOnBackdrop ?? true);
  const snapPoints = useMemo(
    () => (options.snapPoints?.length ? [...options.snapPoints] : undefined),
    [options.snapPoints],
  );
  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={1}
        style={[props.style, styles.sheetBackdrop]}
        pressBehavior={dismissOnBackdrop ? 'close' : 'none'}
        accessible={dismissOnBackdrop}
        accessibilityLabel={translate('common.dismiss')}
        accessibilityHint={null}
      />
    ),
    [dismissOnBackdrop],
  );
  // Gorhom measures the handle separately, so chrome stays outside the scroll viewport.
  const renderHandle = useCallback(
    (props: ComponentProps<typeof BottomSheetHandle>) => (
      <ThemedSafeAreaView edges={['left', 'right']}>
        <BottomSheetHandle {...props} />
        <OverlayChrome
          titleKey={options.titleKey}
          dismiss={() =>
            guarded ? requestDialogClose(entry) : sheet.current?.close()
          }
          testID="app.sheet.dismiss"
        />
      </ThemedSafeAreaView>
    ),
    [entry, guarded, options.titleKey],
  );
  const body = (
    <ThemedSafeAreaView
      edges={['bottom', 'left', 'right']}
      style={[
        options.contentPadding !== false && styles.sheetContent,
        options.fillContent && styles.root,
      ]}
    >
      {renderContent(content, handle)}
    </ThemedSafeAreaView>
  );

  // Keep the individual body controls accessible instead of grouping the entire scroll area.
  return (
    <ThemedBottomSheet
      ref={sheet}
      index={0}
      snapPoints={snapPoints}
      enableDynamicSizing={snapPoints === undefined}
      enablePanDownToClose={!guarded}
      enableContentPanningGesture={options.enableContentPanningGesture ?? true}
      accessible={false}
      topInset={topInset}
      handleComponent={renderHandle}
      backdropComponent={renderBackdrop}
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      onClose={handle.dismiss}
    >
      {options.scroll ? (
        <BottomSheetScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustsScrollIndicatorInsets={false}
        >
          {body}
        </BottomSheetScrollView>
      ) : options.fillContent ? (
        // BottomSheetView is absolutely positioned and measures intrinsic content.
        // Let the sheet bound forms whose own scroll view must leave space for a footer.
        <View style={styles.root}>{body}</View>
      ) : (
        <BottomSheetView>{body}</BottomSheetView>
      )}
    </ThemedBottomSheet>
  );
}
