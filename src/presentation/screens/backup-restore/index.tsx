import { View } from 'react-native';

import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { backupErrorKey } from '@/presentation/utils/backup-error';

import { useBackupRestoreViewModel } from './hook';
import { styles } from './styles';

export function BackupRestoreScreen() {
  const model = useBackupRestoreViewModel();
  const locked = model.busy !== null;
  const preview = model.pickedPackage?.preview;

  return (
    <>
      <Header
        titleKey="backup.title"
        onBack={model.goBack}
        testID="backup.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="backup.screen.root"
      >
        <Block gap="xl">
          <Text t18n="backup.localNotice" tone="secondary" />

          <Card>
            <Block gap="md">
              <Text
                t18n="backup.exportSection"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              <Text t18n="backup.exportPrivacy" tone="secondary" />
              <Button
                t18n="backup.exportButton"
                icon={<Icon name="backup" size="sm" tone="onPrimary" />}
                disabled={locked}
                loading={model.busy === 'export'}
                onPress={model.startExport}
                testID="backup.export"
              />
              {model.pendingIncompleteExport && (
                <Card testID="backup.incomplete">
                  <Block gap="sm">
                    <Text t18n="backup.incompleteTitle" variant="label" />
                    <Text
                      t18n="backup.incompleteDescription"
                      tone="secondary"
                    />
                    <View style={styles.actions}>
                      <Button
                        t18n="backup.exportIncompleteConfirm"
                        disabled={locked}
                        onPress={model.confirmIncompleteExport}
                        testID="backup.incomplete.confirm"
                      />
                      <Button
                        t18n="common.dismiss"
                        variant="outline"
                        disabled={locked}
                        onPress={model.cancelIncompleteExport}
                        testID="backup.incomplete.cancel"
                      />
                    </View>
                  </Block>
                </Card>
              )}
            </Block>
          </Card>

          <Card>
            <Block gap="md">
              <Text
                t18n="backup.importSection"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              <Text t18n="backup.importDescription" tone="secondary" />
              <Button
                t18n="backup.pickButton"
                variant="outline"
                icon={<Icon name="restore" size="sm" tone="action" />}
                disabled={locked}
                loading={model.busy === 'pick'}
                onPress={model.pickBackup}
                testID="backup.pick"
              />

              {preview && (
                <Card testID="backup.preview">
                  <Block gap="xs">
                    <Text t18n="backup.previewTitle" variant="label" />
                    <Text>{`${translate('backup.previewDate')}: ${new Date(
                      preview.exportedAt,
                    ).toLocaleString('vi-VN')}`}</Text>
                    <Text>{`${translate('backup.previewMaterials')}: ${
                      preview.materialsCount
                    }`}</Text>
                    <Text>{`${translate('backup.previewVocabulary')}: ${
                      preview.vocabularyCount
                    }`}</Text>
                    <Text>{`${translate('backup.previewAttempts')}: ${
                      preview.attemptsCount
                    }`}</Text>
                    <Text>{`${translate('backup.previewReviews')}: ${
                      preview.reviewLogsCount
                    }`}</Text>
                    <Text>{`${translate('backup.previewMistakes')}: ${
                      preview.mistakesCount
                    }`}</Text>
                    <Text>{`${translate('backup.previewMedia')}: ${
                      preview.mediaFilesCount
                    }`}</Text>
                    {preview.missingMediaCount > 0 && (
                      <Text tone="secondary">{`${translate(
                        'backup.previewMissingMedia',
                      )}: ${preview.missingMediaCount}`}</Text>
                    )}
                    <Button
                      t18n="backup.restoreButton"
                      variant="destructive"
                      disabled={locked}
                      loading={model.busy === 'restore'}
                      onPress={model.requestRestore}
                      testID="backup.restore"
                    />
                  </Block>
                </Card>
              )}

              {model.confirmRestore && (
                <Card testID="backup.confirm">
                  <Block gap="sm">
                    <Text
                      t18n="backup.confirmTitle"
                      variant="sectionTitle"
                      accessibilityRole="alert"
                    />
                    <Text t18n="backup.confirmDescription" tone="secondary" />
                    <View style={styles.actions}>
                      <Button
                        t18n="backup.confirmAction"
                        variant="destructive"
                        disabled={locked}
                        onPress={model.commitRestore}
                        testID="backup.confirm.proceed"
                      />
                      <Button
                        t18n="common.dismiss"
                        variant="outline"
                        disabled={locked}
                        onPress={model.cancelRestore}
                        testID="backup.confirm.cancel"
                      />
                    </View>
                  </Block>
                </Card>
              )}
            </Block>
          </Card>

          {model.statusMessageKey && (
            <Text
              t18n={model.statusMessageKey}
              accessibilityLiveRegion="polite"
              testID="backup.status"
            />
          )}
          {model.error && (
            <Text
              t18n={backupErrorKey(model.error)}
              tone="error"
              accessibilityRole="alert"
              testID="backup.error"
            />
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
