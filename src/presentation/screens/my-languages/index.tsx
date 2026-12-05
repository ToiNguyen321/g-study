import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { Loading } from '@/presentation/components/loading';
import { Input } from '@/presentation/components/input';
import { resolveLearningLanguage } from '@/domain/services/language-capabilities';
import { GeminiVoicePicker } from '@/presentation/components/gemini-voice-picker';
import { sampleAudioDefaultVoice } from '@/domain/entities/audio/sample-audio';
import { languagePairLabel } from '@/presentation/utils/language-label';

import { useMyLanguagesViewModel } from './hook';

/** Displays learning profiles and delegates all changes to the profile view model. */
export function MyLanguagesScreen() {
  const model = useMyLanguagesViewModel();
  return (
    <>
      <Header titleKey="profiles.title" onBack={model.goBack} />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="profiles.screen"
      >
        <Block gap="md">
          <Text t18n="profiles.support" tone="secondary" />
          {model.editing && (
            <Card>
              <Block gap="sm">
                <Text variant="cardTitle">
                  {languagePairLabel(
                    model.editing.targetLanguage,
                    model.editing.explanationLanguage,
                  )}
                </Text>
                <Input
                  labelKey="settings.learning.dailyGoal"
                  value={model.goal}
                  onChangeText={model.setGoal}
                  keyboardType="number-pad"
                  testID="profile.goal"
                />
                <Text t18n="settings.learning.locale" variant="label" />
                {(['en-US', 'en-GB'] as const).map(locale => (
                  <Button
                    key={locale}
                    text={locale}
                    selected={model.locale === locale}
                    variant={model.locale === locale ? 'secondary' : 'outline'}
                    onPress={() => model.setLocale(locale)}
                    testID={`profile.locale.${locale}`}
                  />
                ))}
                <Text t18n="settings.learning.voice" variant="label" />
                <GeminiVoicePicker
                  voice={model.voice ?? sampleAudioDefaultVoice}
                  onSelect={model.setVoice}
                  disabled={false}
                  testIDPrefix="profile.voice"
                  previewEnabled={false}
                />
                <Button
                  t18n="settings.learning.save"
                  onPress={model.save}
                  testID="profile.save"
                />
                <Button
                  t18n="profiles.cancel"
                  variant="outline"
                  onPress={model.cancelEdit}
                />
              </Block>
            </Card>
          )}
          {model.adding && (
            <Card>
              <Block gap="sm">
                <Text t18n="profiles.target" variant="sectionTitle" />
                <Text t18n="profiles.english" />
                <Text t18n="profiles.explanation" variant="sectionTitle" />
                <Button
                  t18n="profiles.vietnamese"
                  selected={model.addExplanation === 'vi'}
                  variant={
                    model.addExplanation === 'vi' ? 'secondary' : 'outline'
                  }
                  onPress={() => model.setAddExplanation('vi')}
                />
                <Button
                  t18n="profiles.english"
                  selected={model.addExplanation === 'en'}
                  variant={
                    model.addExplanation === 'en' ? 'secondary' : 'outline'
                  }
                  onPress={() => model.setAddExplanation('en')}
                />
                {model.addExplanation === 'en' && (
                  <Text t18n="profiles.incompatible" tone="error" />
                )}
                <Button
                  t18n="profiles.create"
                  disabled={model.addExplanation !== 'vi'}
                  onPress={model.add}
                  testID="profile.create"
                />
                <Button
                  t18n="profiles.cancel"
                  variant="outline"
                  onPress={model.cancelAdd}
                />
              </Block>
            </Card>
          )}
          {model.loading ? (
            <Loading />
          ) : (
            model.profiles.map(item => (
              <Card key={item.id}>
                <Block gap="sm">
                  <Text variant="cardTitle">
                    {languagePairLabel(
                      item.targetLanguage,
                      item.explanationLanguage,
                    )}
                  </Text>
                  {item.id === model.activeId && (
                    <Text t18n="profiles.active" />
                  )}
                  {item.archived && (
                    <Text t18n="profiles.archived" tone="secondary" />
                  )}
                  <Button
                    t18n="profiles.edit"
                    variant="outline"
                    disabled={model.editing !== null || model.adding}
                    onPress={() => model.edit(item)}
                    testID={`profile.edit.${item.id}`}
                  />
                  {!item.archived && item.id !== model.activeId && (
                    <Button
                      t18n="profiles.switch"
                      variant="outline"
                      disabled={
                        model.editing !== null ||
                        model.adding ||
                        !resolveLearningLanguage(item.targetLanguage)
                      }
                      onPress={() => model.confirmSwitch(item.id)}
                      testID={`profile.switch.${item.id}`}
                    />
                  )}
                  <Button
                    t18n={
                      item.archived ? 'profiles.restore' : 'profiles.archive'
                    }
                    variant="outline"
                    disabled={
                      model.editing !== null ||
                      model.adding ||
                      (item.id === model.activeId && !model.canArchiveActive)
                    }
                    onPress={() => model.archive(item.id, !item.archived)}
                    testID={`profile.archive.${item.id}`}
                  />
                  {item.id === model.activeId && !model.canArchiveActive && (
                    <Text t18n="profiles.lastActive" tone="secondary" />
                  )}
                </Block>
              </Card>
            ))
          )}
          <Button
            t18n="profiles.addLanguage"
            disabled={model.editing !== null || model.adding}
            onPress={model.openAdd}
            testID="profile.add"
          />
          {model.existing && <Text t18n="profiles.existing" />}
          {model.error && (
            <Text
              t18n="profiles.error"
              tone="error"
              accessibilityRole="alert"
            />
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
