import { Image, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** A reference label distinguishes generated output from a learner's answer. */
export function TranslationReferenceHeading() {
  return <Text t18n="offlineTranslation.machineReference" variant="label" />;
}

/** Official short 1x badge size: no shrinking, recoloring or redrawing the supplied mark.
 * The density variants keep it legible on high-density displays and dark themes.
 */
export function TranslationAttribution() {
  const { rt } = useUnistyles();
  return (
    <View style={styles.attribution} testID="offlineTranslation.attribution">
      <Text
        t18n="offlineTranslation.resultMetadata"
        variant="caption"
        tone="secondary"
      />
      <Image
        source={
          rt.themeName === 'dark'
            ? require('@/assets/translation/white-short.png')
            : require('@/assets/translation/color-short.png')
        }
        accessibilityLabel={translate('offlineTranslation.googleAttribution')}
        resizeMode="contain"
        style={styles.badge}
        testID="offlineTranslation.badge"
      />
    </View>
  );
}
