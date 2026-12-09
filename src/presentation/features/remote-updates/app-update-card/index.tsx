import type { UpdateManifest } from '@/domain/remote-updates/contract';
import { Card } from '@/presentation/components/card';
import { Block } from '@/presentation/components/block';
import { Text } from '@/presentation/components/text';
import { Button } from '@/presentation/components/button';
import { useAppUpdate } from './hook';

export function AppUpdateCard({
  manifest,
}: {
  manifest: UpdateManifest | null;
}) {
  const { release, url, failed, open } = useAppUpdate(manifest);
  if (!release) return null;
  return (
    <Card testID="updates.app.banner">
      <Block gap="sm">
        <Text t18n="updates.appAvailable" variant="cardTitle" />
        <Text>{`${release.latestVersion} (${release.latestBuild})`}</Text>
        {!url && <Text t18n="updates.storeMissing" tone="secondary" />}
        {failed && <Text t18n="updates.cachedError" tone="error" />}
        <Button
          t18n="updates.openStore"
          disabled={!url}
          onPress={open}
          testID="updates.store"
        />
      </Block>
    </Card>
  );
}
