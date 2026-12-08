import { Pressable, View } from 'react-native';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { DownloadProgressIndicator } from '@/presentation/components/download-progress';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import type { PreparationResource } from './hook';
import { styles } from './styles';

/** Installed packages cannot be selected again; details never claim estimated bytes are measured. */
export function ResourceOption({
  row,
  selected,
  disabled,
  toggle,
}: {
  row: PreparationResource;
  selected: boolean;
  disabled: boolean;
  toggle: () => void;
}) {
  const inactive = disabled || row.ready || !row.supported;
  return (
    <Block gap="sm">
      <Pressable
        accessibilityRole={row.ready ? 'text' : 'checkbox'}
        accessibilityLabel={
          row.ready
            ? `${translate(row.title)}. ${translate(
                'onboarding.resources.installed',
              )}`
            : translate(row.title)
        }
        accessibilityState={{
          checked: row.ready ? undefined : selected,
          disabled: inactive,
        }}
        disabled={inactive}
        onPress={toggle}
        style={[styles.option, selected && !row.ready && styles.selected]}
        testID={`onboarding.resources.${row.id}`}
      >
        <View style={styles.titleRow}>
          <Icon
            name={
              row.id === 'translation'
                ? 'translate'
                : row.id === 'voice'
                ? 'volume'
                : 'microphone'
            }
            tone="action"
          />
          <View style={styles.text}>
            <Text t18n={row.title} variant="cardTitle" />
            <Text variant="caption" tone={row.ready ? 'success' : 'secondary'}>
              {row.ready
                ? translate('onboarding.resources.installed')
                : row.id === 'translation'
                ? translate('onboarding.resources.translationSize')
                : row.bytes !== null
                ? `${row.id === 'voice' ? '≈ ' : ''}${(
                    row.bytes / 1048576
                  ).toFixed(1)} MiB`
                : translate('onboarding.resources.sizeUnknown')}
            </Text>
          </View>
          <View style={row.ready ? styles.readyMark : styles.check}>
            {(row.ready || selected) && (
              <Icon
                name="check"
                size="sm"
                tone={row.ready ? 'success' : 'action'}
              />
            )}
          </View>
        </View>
        <Text
          t18n={
            row.ready && row.id === 'voice'
              ? 'onboarding.resources.voiceReady'
              : row.description
          }
          variant="bodySmall"
          tone="secondary"
        />
        {row.qa && (
          <Text
            t18n="pronunciation.qaPreview"
            variant="caption"
            tone="secondary"
          />
        )}
      </Pressable>
      {row.phase && (
        <Block gap="xs">
          <Text
            t18n={
              row.phase === 'downloading'
                ? 'onboarding.resources.downloading'
                : row.phase === 'verifying'
                ? 'onboarding.resources.verifying'
                : 'onboarding.resources.installing'
            }
            variant="bodySmall"
            tone="secondary"
          />
          {row.phase === 'downloading' && (
            <DownloadProgressIndicator
              progress={row.progress}
              testID={`onboarding.resources.progress.${row.id}`}
            />
          )}
        </Block>
      )}
      {row.error && (
        <Text
          t18n="onboarding.resources.error"
          variant="bodySmall"
          tone="error"
          accessibilityRole="alert"
        />
      )}
    </Block>
  );
}
