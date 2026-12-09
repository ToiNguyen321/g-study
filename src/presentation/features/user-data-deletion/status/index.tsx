import { ActivityIndicator, StatusBar, View } from 'react-native';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { useUnistyles } from 'react-native-unistyles';
import { translate } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Blocking deletion status shared by live cleanup and interrupted-startup recovery. Presentation cannot dismiss or bypass a pending deletion. */
export function UserDataDeletionStatus({
  failed,
  retryDisabled = false,
  onRetry,
}: {
  failed: boolean;
  retryDisabled?: boolean;
  onRetry: () => void;
}) {
  const { theme, rt } = useUnistyles();
  return (
    <>
      <StatusBar
        barStyle={rt.themeName === 'dark' ? 'light-content' : 'dark-content'}
      />
      <ScreenWrapper
        scroll
        padding="none"
        testID="userData.deleting.screen"
        footer={
          <View style={styles.footer}>
            {failed && (
              <Button
                t18n="userData.retry"
                icon={<Icon name="rotate" tone="onPrimary" size="sm" />}
                onPress={onRetry}
                disabled={retryDisabled}
                testID="userData.retry"
              />
            )}
            <Text
              t18n={retryDisabled ? 'startup.retryLimit' : 'userData.keepOpen'}
              variant="caption"
              tone="secondary"
              align="center"
            />
          </View>
        }
      >
        <View style={styles.content}>
          <View style={styles.brand}>
            <Icon name="bookOpen" tone="action" size="sm" />
            <Text variant="label" tone="secondary">
              GStudy English
            </Text>
          </View>
          <View style={styles.center}>
            <View style={styles.summary}>
              <View style={[styles.hero, failed && styles.warningHero]}>
                {failed ? (
                  <FontAwesomeIcon
                    icon={faTriangleExclamation}
                    size={theme.spacing.xxxl}
                    color={theme.colors.status.warning}
                  />
                ) : (
                  // A compact hero spinner has no duplicate visible label; its surrounding title supplies the status.
                  <ActivityIndicator
                    size="large"
                    color={theme.colors.action.primary}
                    accessibilityRole="progressbar"
                    accessibilityLabel={translate('userData.deleting')}
                  />
                )}
              </View>
              <Text
                t18n={failed ? 'userData.failedTitle' : 'userData.deleting'}
                variant="screenTitle"
                align="center"
                accessibilityRole="header"
                testID="userData.status.title"
              />
              <Text
                t18n={
                  failed ? 'userData.failed' : 'userData.runningDescription'
                }
                tone="secondary"
                align="center"
                accessibilityLiveRegion="polite"
                testID="userData.status.description"
              />
              <View style={styles.assurance}>
                <Icon name="check" tone="action" size="sm" />
                <View style={styles.assuranceCopy}>
                  <Text t18n="userData.packsTitle" variant="label" />
                  <Text
                    t18n="userData.packsDescription"
                    variant="bodySmall"
                    tone="secondary"
                  />
                </View>
              </View>
            </View>
          </View>
        </View>
      </ScreenWrapper>
    </>
  );
}
