import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useUserDataDeletionScreen } from './hook';

/** Explains local deletion scope and backup limits before the explicit confirmation step. */
export function UserDataDeletionScreen() {
  const model = useUserDataDeletionScreen();
  return (
    <>
      <Header
        titleKey="userData.title"
        onBack={model.goBack}
        testID="userData.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="userData.screen"
        footer={
          <Block gap="md">
            <Button
              t18n="userData.delete"
              variant="destructive"
              onPress={model.confirm}
              testID="userData.delete"
            />
          </Block>
        }
      >
        <Block gap="xl">
          <Text t18n="userData.intro" tone="secondary" />
          <Card>
            <Block gap="md">
              <Text t18n="userData.removedTitle" variant="sectionTitle" />
              <Text t18n="userData.removed" />
            </Block>
          </Card>
          <Card>
            <Block gap="md">
              <Text t18n="userData.keptTitle" variant="sectionTitle" />
              <Text t18n="userData.kept" />
            </Block>
          </Card>
          <Text t18n="userData.external" tone="secondary" />
          <Text t18n="userData.backupHint" tone="secondary" />
          <Button
            t18n="settings.data.backup"
            variant="outline"
            onPress={model.openBackup}
            testID="userData.backup"
          />
        </Block>
      </ScreenWrapper>
    </>
  );
}
