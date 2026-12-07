import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';

import type { TranslationKey } from '@/locales/i18n';

/** Credential fields and explicit connection actions. Secret IO belongs to the screen ViewModel. */
export function ConnectionSettings({
  busy,
  testing,
  removing,
  configured,
  error,
  keyInput,
  onTest,
  onRemove,
  setKey,
  showKey,
  toggleShowKey,
  translation,
}: {
  busy: boolean;
  testing: boolean;
  removing: boolean;
  configured?: boolean;
  error?: TranslationKey;
  keyInput: string;
  onTest: () => void;
  onRemove: () => void;
  setKey: (key: string) => void;
  showKey: boolean;
  toggleShowKey: () => void;
  translation?: string;
}) {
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
              value={keyInput}
              onChangeText={setKey}
              secureTextEntry={!showKey}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              textContentType="none"
              maxLength={512}
              disabled={busy}
            />
            <Button
              t18n={
                showKey ? 'settings.gemini.hideKey' : 'settings.gemini.showKey'
              }
              variant="outline"
              icon={<Icon name="eye" size="sm" tone="action" />}
              onPress={toggleShowKey}
              disabled={busy}
              testID="settings.gemini.toggleKey"
            />
            {configured && (
              <>
                <Button
                  t18n="settings.gemini.test"
                  onPress={onTest}
                  testID="settings.gemini.test"
                  variant="outline"
                  disabled={busy}
                  loading={testing}
                />
                {translation !== undefined && (
                  <Block gap="xs">
                    <Text t18n="settings.gemini.sample" variant="label" />
                    <Text accessibilityLiveRegion="polite">{translation}</Text>
                  </Block>
                )}
                <Button
                  t18n="settings.gemini.remove"
                  onPress={onRemove}
                  testID="settings.gemini.remove"
                  variant="destructive"
                  disabled={busy}
                  loading={removing}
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
