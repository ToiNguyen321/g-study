import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { PreferencesForm } from './components/preferences-form';
import { useLearningSetupViewModel } from './hook';
import type { StaticScreenProps } from '@react-navigation/native';

/** Optional settings entry to configure the current learning profile. */
export function LearningSetupScreen({
  route,
}: StaticScreenProps<{ required?: boolean } | undefined>) {
  const required = route.params?.required === true;
  const model = useLearningSetupViewModel(required);
  const draft = model.draft;
  const prefs = draft?.preferences;
  return (
    <>
      <Header
        titleKey="setup.title"
        onBack={
          required && (!draft || draft.step === 0) ? undefined : model.goBack
        }
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="onboarding.setup"
      >
        <Block gap="md">
          {!draft && !model.error && <Loading />}
          {draft && draft.step < 2 && (
            <Card>
              <Block gap="md">
                <Text
                  t18n={draft.step === 0 ? 'setup.intro1' : 'setup.intro2'}
                  variant="sectionTitle"
                />
                <Text
                  t18n={
                    draft.step === 0
                      ? 'setup.intro1Detail'
                      : 'setup.intro2Detail'
                  }
                  tone="secondary"
                />
                <Text t18n="settings.uiLanguage" variant="label" />
                {(['vi', 'en'] as const).map(locale => (
                  <Button
                    key={locale}
                    text={locale === 'vi' ? 'Tiếng Việt' : 'English'}
                    selected={model.uiLocale === locale}
                    variant={
                      model.uiLocale === locale ? 'secondary' : 'outline'
                    }
                    onPress={() => model.selectUiLanguage(locale)}
                    testID={`setup.uiLocale.${locale}`}
                  />
                ))}
                <Button
                  t18n="setup.next"
                  onPress={() => model.setStep(draft.step === 0 ? 1 : 2)}
                  testID="setup.next"
                />
                <Button
                  t18n="setup.skip"
                  variant="outline"
                  onPress={() => model.setStep(2)}
                  testID="setup.skip"
                />
                {draft.step === 1 && (
                  <Button
                    t18n="setup.back"
                    variant="ghost"
                    onPress={() => model.setStep(0)}
                  />
                )}
              </Block>
            </Card>
          )}
          {draft?.step === 2 && prefs && (
            <>
              <PreferencesForm
                target={model.target}
                explanation={model.explanation}
                preferences={prefs}
                onChange={model.setPreferences}
                onToggleGoal={model.toggleGoal}
                primaryLanguage={model.primaryLanguage}
                pairValid={model.pairValid}
                explanationExplicit={model.explanationExplicit}
                onSelectPrimary={model.setPrimaryLanguage}
                onSelectExplanation={model.selectExplanation}
              />
              <Button
                t18n="setup.next"
                disabled={!model.pairValid}
                onPress={() => model.setStep(3)}
                testID="setup.resources"
              />
              <Button
                t18n="setup.back"
                variant="ghost"
                onPress={() => model.setStep(1)}
              />
            </>
          )}
          {draft?.step === 3 && (
            <Card>
              <Block gap="md">
                <Text t18n="setup.resources" variant="sectionTitle" />
                <Text t18n="setup.resourcesDetail" tone="secondary" />
                <Button
                  t18n="setup.start"
                  loading={model.saving}
                  onPress={model.finish}
                  testID="setup.start"
                />
                <Button
                  t18n="setup.back"
                  variant="outline"
                  disabled={model.saving}
                  onPress={() => model.setStep(2)}
                />
              </Block>
            </Card>
          )}
          {required && draft && (
            <Button
              t18n="settings.data.backup"
              variant="ghost"
              disabled={model.saving}
              onPress={model.restoreBackup}
              testID="setup.restore"
            />
          )}
          {(draft || model.error) && <Button t18n="setup.discard" variant="ghost" disabled={model.saving} onPress={model.requestDiscard} testID="setup.discard" />}
          {model.error && (
            <Block gap="sm">
              <Text t18n="setup.error" tone="error" accessibilityRole="alert" />
              {!draft && <Button t18n="common.retry" onPress={model.retry} />}
            </Block>
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
