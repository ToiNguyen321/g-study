import { View } from 'react-native';

import type { StudyWidgetPrivacyState } from '@/domain/entities/widget/study-widget';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';

import { styles } from '../../styles';

/** S17 presentation preferences for iOS Live Activity and Lock Screen study content opt-in. */
export function WidgetSettings({
  privacy,
  saving,
  error,
  onSelectLiveActivity,
  onSelectLockContent,
  onConfirmLockContent,
}: {
  privacy: StudyWidgetPrivacyState;
  saving: boolean;
  error: boolean;
  onSelectLiveActivity: (enabled: boolean) => void;
  onSelectLockContent: (enabled: boolean) => void;
  onConfirmLockContent: () => void;
}) {
  if (!privacy.supported) return null;

  return (
    <Card testID="settings.widgets.card">
      <Block gap="md">
        <Text
          t18n="settings.widgets.title"
          variant="sectionTitle"
          accessibilityRole="header"
        />

        {privacy.liveActivitySupported && (
          <Block gap="xs">
            <Text t18n="settings.widgets.liveActivity" variant="label" />
            <Text
              t18n="settings.widgets.liveActivityDesc"
              tone="secondary"
              variant="bodySmall"
            />
            <View style={styles.chips}>
              {([true, false] as const).map(enabled => {
                const selected = privacy.liveActivityEnabled === enabled;
                return (
                  <Button
                    key={String(enabled)}
                    t18n={
                      enabled ? 'settings.widgets.on' : 'settings.widgets.off'
                    }
                    selected={selected}
                    variant={selected ? 'secondary' : 'outline'}
                    disabled={saving}
                    onPress={() => onSelectLiveActivity(enabled)}
                    testID={`settings.widget.liveActivity.${
                      enabled ? 'on' : 'off'
                    }`}
                  />
                );
              })}
            </View>
            {!privacy.liveActivityEnabled ? (
              <Text
                t18n="settings.widgets.liveActivityOff"
                variant="caption"
                tone="secondary"
              />
            ) : (
              !privacy.liveActivityAuthorized && (
                <Text
                  t18n="settings.widgets.liveActivityUnavailable"
                  variant="caption"
                  tone="secondary"
                />
              )
            )}
          </Block>
        )}

        <Block gap="xs">
          <Text t18n="settings.widgets.lockContent" variant="label" />
          <Text
            t18n="settings.widgets.lockContentDesc"
            tone="secondary"
            variant="bodySmall"
          />
          <View style={styles.chips}>
            {([true, false] as const).map(enabled => {
              const selected = privacy.lockContentPersisted === enabled;
              return (
                <Button
                  key={String(enabled)}
                  t18n={
                    enabled ? 'settings.widgets.on' : 'settings.widgets.off'
                  }
                  selected={selected}
                  variant={selected ? 'secondary' : 'outline'}
                  disabled={saving}
                  onPress={() => onSelectLockContent(enabled)}
                  testID={`settings.widget.lockContent.${
                    enabled ? 'on' : 'off'
                  }`}
                />
              );
            })}
          </View>

          {privacy.lockContentPersisted && privacy.needsReconfirm && (
            <Block gap="xs" testID="settings.widget.reconfirm">
              <Text
                t18n="settings.widgets.reconfirmTitle"
                variant="caption"
                tone="secondary"
              />
              <View style={styles.chips}>
                <Button
                  t18n="settings.widgets.confirm"
                  variant="secondary"
                  disabled={saving}
                  onPress={onConfirmLockContent}
                  testID="settings.widget.lockContent.confirm"
                />
                <Button
                  t18n="settings.widgets.turnOff"
                  variant="outline"
                  disabled={saving}
                  onPress={() => onSelectLockContent(false)}
                  testID="settings.widget.lockContent.turnOff"
                />
              </View>
            </Block>
          )}
        </Block>

        {(error || privacy.pendingError) && (
          <Text
            t18n="settings.widgets.savingError"
            tone="error"
            accessibilityRole="alert"
            testID="settings.widget.error"
          />
        )}
      </Block>
    </Card>
  );
}

