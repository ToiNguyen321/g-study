import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { GeminiVoicePicker } from '@/presentation/components/gemini-voice-picker';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

import { ConnectionSettings } from './components/connection-settings';
import { useGeminiSettingsViewModel } from './hook';

/** Gemini connection and voice settings; one fixed footer saves the screen's drafts. */
export function GeminiSettingsScreen() {
  const model = useGeminiSettingsViewModel();
  const busy = model.busy !== undefined;
  return (
    <>
      <Header
        titleKey="settings.gemini.title"
        onBack={model.goBack}
        testID="settings.gemini.header"
      />
      <ScreenWrapper
        scroll
        keyboardAware
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="settings.gemini.screen"
        footer={
          <Block gap="sm">
            {model.saved && (
              <Text
                t18n="settings.gemini.saved"
                accessibilityLiveRegion="polite"
                testID="settings.gemini.saved"
              />
            )}
            <Button
              t18n={model.key.trim() ? 'settings.gemini.save' : 'common.save'}
              onPress={() => model.run('save')}
              disabled={!model.canSave}
              loading={model.busy === 'save'}
              testID="settings.gemini.save"
            />
          </Block>
        }
      >
        <Block gap="lg">
          {model.configured === undefined && !model.error && <Loading />}
          <ConnectionSettings
            busy={busy}
            testing={model.busy === 'test'}
            removing={model.busy === 'remove'}
            configured={model.configured}
            error={model.error}
            keyInput={model.key}
            setKey={model.setKey}
            showKey={model.showKey}
            toggleShowKey={model.toggleShowKey}
            translation={model.translation}
            onTest={() => model.run('test')}
            onRemove={() => model.run('remove')}
          />
          <Card>
            <Block gap="md">
              <Text
                t18n="settings.learning.voice"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              <GeminiVoicePicker
                voice={model.voice}
                onSelect={model.setVoice}
                disabled={busy}
                testIDPrefix="settings.learning.voice"
              />
            </Block>
          </Card>
        </Block>
      </ScreenWrapper>
    </>
  );
}
