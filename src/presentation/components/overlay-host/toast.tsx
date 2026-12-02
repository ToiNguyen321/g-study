import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/presentation/components/card';
import { IconButton } from '@/presentation/components/icon-button';
import { Text } from '@/presentation/components/text';

import { renderContent } from './hook';
import type { ToastEntry } from './hook';
import { styles } from './styles';

export function Toast({ entry }: { entry: ToastEntry }) {
  const { content, handle, options } = entry;
  const isError = options.tone === 'error';
  const tone = isError
    ? 'error'
    : options.tone === 'success'
    ? 'success'
    : 'primary';

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={styles.toastOverlay}
      pointerEvents="box-none"
    >
      <View style={styles.toastContainer} pointerEvents="box-none">
        <Card testID="app.feedback.message">
          <View style={styles.toastRow}>
            <View style={styles.title} accessibilityLiveRegion="polite">
              {typeof content === 'string' ? (
                <Text
                  t18n={content}
                  tone={tone}
                  accessibilityRole={isError ? 'alert' : 'text'}
                />
              ) : (
                renderContent(content, handle)
              )}
            </View>
            <IconButton
              icon="close"
              labelKey="common.dismiss"
              onPress={handle.dismiss}
              testID="app.feedback.dismiss"
            />
          </View>
        </Card>
      </View>
    </SafeAreaView>
  );
}
