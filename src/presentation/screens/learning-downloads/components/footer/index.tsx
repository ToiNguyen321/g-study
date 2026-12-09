import type { DownloadJob } from '@/domain/remote-updates/batch';
import type { DownloadPlan } from '@/domain/remote-updates/planner';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { formatContentBytes } from '@/presentation/features/remote-updates/format';
import { translate } from '@/locales/i18n';
/** A single primary action: pending jobs own the footer until canceled or completed. Never offer a second Start over a retry. */
export function DownloadFooter({
  job,
  plan,
  hasManifest,
  hasSelection,
  busy,
  online,
  onStart,
  onPause,
  onResume,
  onCancel,
}: {
  job: DownloadJob | null;
  plan: DownloadPlan | null;
  hasManifest: boolean;
  hasSelection: boolean;
  busy: boolean;
  online: boolean | null;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
}) {
  const pending =
    job &&
    (job.state === 'running' ||
      job.state === 'paused' ||
      job.state === 'partial');
  if (pending)
    return (
      <Block gap="sm">
        <Button
          t18n={
            job.state === 'running'
              ? 'downloads.pause'
              : job.state === 'partial'
              ? 'downloads.retry'
              : 'downloads.resume'
          }
          onPress={job.state === 'running' ? onPause : onResume}
          disabled={job.state !== 'running' && (busy || online === false)}
          testID={
            job.state === 'running' ? 'downloads.pause' : 'downloads.resume'
          }
        />
        <Button
          t18n={job.state === 'partial' ? 'common.dismiss' : 'updates.cancel'}
          variant="ghost"
          onPress={onCancel}
          testID="downloads.cancel"
        />
      </Block>
    );
  return (
    <Block gap="sm">
      <Text variant="bodySmall" tone="secondary" testID="downloads.summary">{`${
        plan?.lessons ?? 0
      } ${translate('downloads.lessonsShort')} · ${
        plan?.decks ?? 0
      } ${translate('downloads.decksShort')}`}</Text>
      <Text variant="label" testID="downloads.bytes">{`${translate(
        'updates.bytes',
      )}: ${formatContentBytes(plan?.networkBytes ?? 0)}`}</Text>
      <Button
        t18n={
          !hasManifest
            ? 'downloads.metadataRequired'
            : !hasSelection
            ? 'downloads.chooseSelection'
            : plan?.items.length
            ? 'updates.download'
            : 'downloads.complete'
        }
        onPress={onStart}
        disabled={!plan?.items.length || busy || online === false}
        testID="downloads.start"
      />
    </Block>
  );
}
