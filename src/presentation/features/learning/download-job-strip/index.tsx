import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { View } from 'react-native';
import { DownloadProgressIndicator } from '@/presentation/components/download-progress';
import { formatContentBytes } from '@/presentation/features/remote-updates/format';
import { styles } from './styles';
import type { DownloadJob } from '@/domain/remote-updates/batch';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { translate } from '@/locales/i18n';

/** Small shared presentation only: list, detail and manager receive the same coordinator snapshot. */
export function DownloadJobStrip({
  job,
  mode = 'inline',
  onPause,
  onResume,
  onCancel,
  onManage,
}: {
  job: DownloadJob | null;
  mode?: 'inline' | 'manager';
  onPause?: () => void;
  onResume?: () => void;
  onCancel?: () => void;
  onManage?: () => void;
}) {
  // Completed/canceled jobs remain persisted for recovery, but are not permanent UI banners.
  if (!job || job.state === 'ready' || job.state === 'canceled') return null;
  const ready = Object.values(job.outcomes).filter(v => v === 'ready').length;
  // Only an active transfer belongs beside learning content. Recovery errors stay in the manager.
  if (mode === 'inline') {
    if (job.state !== 'running') return null;
    return (
      <View style={styles.inline} testID="downloads.job">
        <View style={styles.message}>
          <Text variant="caption">{`${translate(
            'downloads.state.running',
          )} · ${ready}/${job.plan.items.length}`}</Text>
        </View>
        {onManage && (
          <IconButton
            icon="download"
            labelKey="downloads.manage"
            onPress={onManage}
            testID="downloads.manage"
          />
        )}
      </View>
    );
  }
  if (job.state === 'partial')
    return (
      <View style={styles.notice} testID="downloads.job">
        <Icon name="warning" tone="warning" size="sm" />
        <View style={styles.message}>
          <Text
            variant="bodySmall"
            tone="secondary"
            t18n={
              job.error === 'network'
                ? 'downloads.networkError'
                : job.error === 'noSpace'
                ? 'downloads.noSpace'
                : 'downloads.downloadFailed'
            }
            testID="downloads.failure"
          />
        </View>
      </View>
    );
  return (
    <View style={styles.card} testID="downloads.job">
      <Text variant="label" accessibilityLiveRegion="polite">{`${translate(
        job.state === 'running'
          ? `downloads.phase.${job.phase}`
          : `downloads.state.${job.state}`,
      )} · ${ready}/${job.plan.items.length}`}</Text>
      {(job.bytes > 0 || job.state === 'running') && (
        <Text variant="caption">{`${translate(
          'downloads.received',
        )}: ${formatContentBytes(job.bytes)}`}</Text>
      )}
      {(ready > 0 || job.state === 'running') && job.plan.items.length > 0 && (
        <DownloadProgressIndicator
          progress={{
            completed: ready,
            total: job.plan.items.length,
            unit: 'units',
          }}
          testID="downloads.progress"
        />
      )}
      {job.error && (
        <Text
          t18n={
            job.error === 'noSpace'
              ? 'downloads.noSpace'
              : job.error === 'network'
              ? 'downloads.networkError'
              : 'downloads.downloadFailed'
          }
          tone="error"
        />
      )}
      <View style={styles.actions}>
        {onPause && job.state === 'running' && (
          <Button
            t18n="downloads.pause"
            variant="outline"
            onPress={onPause}
            testID="downloads.pause"
          />
        )}
        {onResume && job.state === 'paused' && (
          <Button
            t18n="downloads.resume"
            variant="outline"
            onPress={onResume}
            testID="downloads.resume"
          />
        )}
        {onCancel && (job.state === 'running' || job.state === 'paused') && (
          <Button
            t18n="updates.cancel"
            variant="ghost"
            onPress={onCancel}
            testID="downloads.cancel"
          />
        )}
        {onManage && (
          <Button
            t18n="downloads.manage"
            variant="ghost"
            onPress={onManage}
            testID="downloads.manage"
          />
        )}
      </View>
    </View>
  );
}
