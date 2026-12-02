import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';

import { useGeminiSettingsViewModel } from './hook';

export function GeminiSettings() {
  const {
    busy,
    configured,
    error,
    key,
    run,
    setKey,
    showKey,
    toggleShowKey,
    translation,
  } = useGeminiSettingsViewModel();

  return (
    <Card>
      <Block gap="md">
        <Text
          t18n="settings.gemini.title"
          variant="sectionTitle"
          accessibilityRole="header"
        />
        <Text
          t18n="settings.gemini.description"
          variant="bodySmall"
          tone="secondary"
        />
        {configured !== undefined && (
          <>
            <Text
              t18n={
                configured
                  ? 'settings.gemini.configured'
                  : 'settings.gemini.unconfigured'
              }
              accessibilityLiveRegion="polite"
            />
            <Input
              labelKey={
                configured ? 'settings.gemini.newKey' : 'settings.gemini.key'
              }
              testID="settings.gemini.key"
              value={key}
              onChangeText={setKey}
              secureTextEntry={!showKey}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              textContentType="none"
              maxLength={512}
              disabled={busy !== undefined}
            />
            <Button
              t18n={
                showKey ? 'settings.gemini.hideKey' : 'settings.gemini.showKey'
              }
              variant="ghost"
              icon={<Icon name="eye" size="sm" tone="action" />}
              onPress={toggleShowKey}
              disabled={busy !== undefined}
              testID="settings.gemini.toggleKey"
            />
            <Button
              t18n="settings.gemini.save"
              onPress={() => run('save')}
              testID="settings.gemini.save"
              disabled={busy !== undefined || key.trim().length === 0}
              loading={busy === 'save'}
            />
            {configured && (
              <>
                <Button
                  t18n="settings.gemini.test"
                  onPress={() => run('test')}
                  testID="settings.gemini.test"
                  variant="outline"
                  disabled={busy !== undefined}
                  loading={busy === 'test'}
                />
                {translation !== undefined && (
                  <Block gap="xs">
                    <Text t18n="settings.gemini.sample" variant="label" />
                    <Text accessibilityLiveRegion="polite">{translation}</Text>
                  </Block>
                )}
                <Button
                  t18n="settings.gemini.remove"
                  onPress={() => run('remove')}
                  testID="settings.gemini.remove"
                  variant="destructive"
                  disabled={busy !== undefined}
                  loading={busy === 'remove'}
                />
              </>
            )}
          </>
        )}
        {error !== undefined && (
          <Text t18n={error} tone="error" accessibilityLiveRegion="polite" />
        )}
      </Block>
    </Card>
  );
}
