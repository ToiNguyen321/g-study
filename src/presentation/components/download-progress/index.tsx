import { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { DownloadProgress } from '@/domain/services/download-progress';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';
import { IndeterminateProgress } from './indeterminate';

/** Shows measured bytes/units only. Unknown SDK progress shows elapsed time,
 * never a simulated percentage. Unmounting on completion/cancel clears the clock.
 */
export function DownloadProgressIndicator({
  progress,
  testID,
  startedAt,
  indeterminate = false,
}: {
  progress: DownloadProgress | null;
  testID: string;
  startedAt?: number;
  indeterminate?: boolean;
}) {
  const [mountedAt] = useState(Date.now);
  const started = startedAt ?? mountedAt;
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (progress) return;
    const update = () =>
      setSeconds(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [progress, started]);
  if (!progress) {
    const elapsed = `${Math.floor(seconds / 60)}:${String(
      seconds % 60,
    ).padStart(2, '0')}`;
    const label = `${translate('download.elapsed')}: ${elapsed}`;
    if (!indeterminate)
      return (
        <Text tone="secondary" variant="bodySmall" testID={testID}>
          {label}
        </Text>
      );
    return (
      <Block gap="xs" testID={testID}>
        <IndeterminateProgress testID={`${testID}.pendingBar`} />
        <Text tone="secondary" variant="bodySmall">
          {label}
        </Text>
      </Block>
    );
  }
  const percent = Math.floor((progress.completed / progress.total) * 100);
  const label =
    progress.unit === 'bytes'
      ? `${(progress.completed / 1048576).toFixed(1)} / ${(
          progress.total / 1048576
        ).toFixed(1)} MiB · ${percent}%`
      : `${percent}%`;
  return (
    <Block gap="xs" testID={testID}>
      <Text variant="bodySmall" tone="secondary">{`${translate(
        'download.transferred',
      )}: ${label}`}</Text>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityLabel={translate('download.progress')}
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        testID={`${testID}.bar`}
      >
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
    </Block>
  );
}
