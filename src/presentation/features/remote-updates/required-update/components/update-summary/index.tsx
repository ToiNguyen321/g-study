import { View } from 'react-native';
import { faCloudArrowDown } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { useUnistyles } from 'react-native-unistyles';
import type { AppRelease } from '@/domain/remote-updates/contract';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Presentational content only; the gate owns policy, persistence and recovery decisions. */
export function UpdateSummary({
  release,
  failure,
}: {
  release: AppRelease | null;
  failure: 'store' | 'check' | null;
}) {
  const { theme } = useUnistyles();
  return (
    <View style={styles.summary}>
      <View
        style={styles.illustration}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* Hero artwork needs a larger size than shared control icons; keep its size local to this screen. */}
        <FontAwesomeIcon
          icon={faCloudArrowDown}
          size={theme.spacing.xxxl}
          color={theme.colors.action.primary}
        />
      </View>
      <Text
        t18n={release ? 'updates.required.title' : 'updates.required.readError'}
        variant="display"
        align="center"
        accessibilityRole="header"
      />
      <Text
        t18n={
          release
            ? 'updates.required.description'
            : 'updates.required.readDescription'
        }
        align="center"
        tone="secondary"
      />
      {release && (
        <>
          <View style={styles.badge}>
            <Text
              variant="label"
              tone="onSelected"
              testID="updates.required.version"
            >
              {translate('updates.required.version').replace(
                '%{version}',
                release.latestVersion,
              )}
            </Text>
          </View>
          <View style={styles.assurance} testID="updates.required.assurance">
            <Icon name="check" tone="action" />
            <View style={styles.assuranceCopy}>
              <Text t18n="updates.required.dataTitle" variant="label" />
              <Text
                t18n="updates.required.dataDescription"
                variant="bodySmall"
                tone="secondary"
              />
            </View>
          </View>
        </>
      )}
      {failure && (
        <View style={styles.error}>
          <Text
            t18n={
              failure === 'store'
                ? 'updates.required.storeError'
                : 'updates.required.checkError'
            }
            variant="bodySmall"
            tone="error"
            align="center"
            accessibilityLiveRegion="polite"
            testID="updates.required.error"
          />
        </View>
      )}
    </View>
  );
}
