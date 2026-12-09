import { formatContentBytes } from '@/presentation/features/remote-updates/format';
import type { DownloadPlan } from '@/domain/remote-updates/planner';
import { Block } from '@/presentation/components/block';
import { Text } from '@/presentation/components/text';
import { Button } from '@/presentation/components/button';
import { translate } from '@/locales/i18n';

export function DownloadConfirmation({
  plan,
  onConfirm,
  onCancel,
}: {
  plan: DownloadPlan;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Block gap="md">
      <Text>{`${plan.lessons} ${translate('learning.lessons')} · ${
        plan.decks
      } ${translate('learning.decks')} · ${plan.entries} ${translate(
        'downloads.entries',
      )}`}</Text>
      <Text>{`${translate('updates.bytes')}: ${formatContentBytes(
        plan.networkBytes,
      )}`}</Text>
      <Text>{`${translate('downloads.staging')}: ${formatContentBytes(
        plan.stagingBytes,
      )}`}</Text>
      <Text t18n="downloads.cacheOnly" tone="secondary" />
      <Button
        t18n="common.cancel"
        variant="outline"
        onPress={onCancel}
        testID="downloads.confirm.cancel"
      />
      <Button
        t18n="updates.download"
        onPress={onConfirm}
        testID="downloads.confirm"
      />
    </Block>
  );
}
