import { Image, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** Official bundled badges, unaltered and offline. Native Image is used because
 * the app has no image primitive; fixed dimensions preserve the supplied word mark.
 */
export function TranslationAttribution() {
  const { rt } = useUnistyles();
  return (
    <View style={styles.attribution} testID="offlineTranslation.attribution">
      <Text
        t18n="offlineTranslation.machineReference"
        variant="caption"
        tone="secondary"
      />
      <Image
        source={
          rt.themeName === 'dark'
            ? require('@/assets/translation/white-regular.png')
            : require('@/assets/translation/color-regular.png')
        }
        accessibilityLabel={translate('offlineTranslation.googleAttribution')}
        style={styles.badge}
      />
    </View>
  );
}
