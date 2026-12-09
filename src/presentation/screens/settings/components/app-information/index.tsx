import { useNavigation } from '@react-navigation/native';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { useAppBuildInfo } from '@/app/app-build-info';
import { offlineTranslationModels } from '@/di/offline-translation';
import type { TranslationKey } from '@/locales/i18n';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { remoteUpdatesEnabled } from '@/presentation/features/remote-updates/use-updates';

import { styles } from '../../styles';
import { SettingsLink } from '../settings-link';
import { AboutHighlights } from './about-highlights';
import documents from './documents.json';
import { LicenseNotices } from './license-notices';
import publisherInfo from './publisher.json';

const publisher: {
  name: string | null;
  supportEmail: string | null;
  privacyUrl: string | null;
  termsUrl: string | null;
  copyrightYear: number;
} = publisherInfo;

const copyright = `© ${publisher.copyrightYear} ${
  publisher.name ?? 'GStudy English'
}`;

function useVersionLabel() {
  const buildInfo = useAppBuildInfo();
  if (!buildInfo?.version)
    return translate('settings.about.versionUnavailable');
  const detail = buildInfo.build
    ? `${buildInfo.version} (${buildInfo.build})`
    : buildInfo.version;
  return `${translate('settings.about.version')} ${detail}`;
}

/** Entry points remain available offline and open dedicated reading screens. */
export function AppInformationLinks() {
  const navigation = useNavigation();
  const version = useVersionLabel();

  return (
    <Card testID="settings.appInfo">
      <Block gap="sm">
        <Text
          t18n="settings.appInfo.title"
          variant="sectionTitle"
          accessibilityRole="header"
        />
        <SettingsLink
          title="settings.about.title"
          descriptionText={version}
          icon="bookOpen"
          onPress={() => navigation.navigate('AboutApp')}
          testID="settings.about.open"
        />
        {remoteUpdatesEnabled && (
          <>
            <View style={styles.divider} />
            <SettingsLink
              title="updates.title"
              icon="repeat"
              onPress={() => navigation.navigate('UpdateSettings')}
              testID="settings.updates"
            />
          </>
        )}
        <View style={styles.divider} />
        <SettingsLink
          title="settings.privacy.title"
          icon="eye"
          onPress={() => navigation.navigate('PrivacyPolicy')}
          testID="settings.privacy.open"
        />
        <View style={styles.divider} />
        <SettingsLink
          title="settings.terms.title"
          icon="note"
          onPress={() => navigation.navigate('TermsOfUse')}
          testID="settings.terms.open"
        />
        <Text variant="caption" tone="secondary" align="center">
          {copyright}
        </Text>
      </Block>
    </Card>
  );
}

function InformationScreen({
  title,
  testID,
  children,
}: {
  title: TranslationKey;
  testID: string;
  children: ReactNode;
}) {
  const { goBack } = useNavigation();
  return (
    <>
      <Header titleKey={title} onBack={goBack} testID={`${testID}.header`} />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID={testID}
      >
        <Block gap="lg">{children}</Block>
      </ScreenWrapper>
    </>
  );
}

export function AboutAppScreen() {
  const version = useVersionLabel();
  return (
    <InformationScreen
      title="settings.about.title"
      testID="settings.about.screen"
    >
      <Card>
        <Block gap="sm">
          <Text variant="sectionTitle" accessibilityRole="header">
            GStudy English
          </Text>
          <Text tone="secondary" testID="settings.about.version">
            {version}
          </Text>
          <Text t18n="settings.about.description" />
          <Text tone="secondary" variant="caption">
            {copyright}
          </Text>
        </Block>
      </Card>
      <AboutHighlights />
      <Block gap="sm">
        <Text
          t18n="settings.about.attributionTitle"
          variant="sectionTitle"
          accessibilityRole="header"
        />
        <Text t18n="settings.about.attribution" />
      </Block>
      <LicenseNotices />
      <Contact />
    </InformationScreen>
  );
}

function ExternalDocumentLink({
  label,
  url,
}: {
  label: TranslationKey;
  url: string;
}) {
  const [failed, setFailed] = useState(false);
  async function open() {
    try {
      await Linking.openURL(url);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return (
    <Block gap="xs">
      <Button t18n={label} variant="outline" onPress={open} />
      {failed && (
        <Text
          t18n="settings.appInfo.linkError"
          tone="error"
          accessibilityRole="alert"
        />
      )}
    </Block>
  );
}

function Contact() {
  if (!publisher.supportEmail) return null;
  return (
    <Block gap="xs">
      <Text
        t18n="settings.appInfo.contact"
        variant="cardTitle"
        accessibilityRole="header"
      />
      <Text>{publisher.supportEmail}</Text>
      <ExternalDocumentLink
        label="settings.appInfo.email"
        url={`mailto:${publisher.supportEmail}`}
      />
    </Block>
  );
}

function LegalDocument({
  kind,
  title,
  publicUrl,
}: {
  kind: 'privacy' | 'terms';
  title: TranslationKey;
  publicUrl: string | null;
}) {
  const sections: ReadonlyArray<{
    title: string;
    body: string;
    requiresOfflineTranslation?: boolean;
  }> = documents[kind].vi;
  const visibleSections = sections.filter(
    section =>
      offlineTranslationModels.available || !section.requiresOfflineTranslation,
  );
  return (
    <InformationScreen title={title} testID={`settings.${kind}.screen`}>
      {visibleSections.map(section => (
        <Block key={section.title} gap="xs">
          <Text variant="cardTitle" accessibilityRole="header">
            {section.title}
          </Text>
          <Text>{section.body}</Text>
        </Block>
      ))}
      {offlineTranslationModels.available && (
        <>
          <ExternalDocumentLink
            label="offlineTranslation.terms"
            url="https://developers.google.com/ml-kit/terms"
          />
          <ExternalDocumentLink
            label="offlineTranslation.privacy"
            url="https://policies.google.com/privacy"
          />
        </>
      )}
      <Contact />
      {publicUrl && (
        <ExternalDocumentLink
          label="settings.appInfo.publicDocument"
          url={publicUrl}
        />
      )}
    </InformationScreen>
  );
}

export function PrivacyPolicyScreen() {
  return (
    <LegalDocument
      kind="privacy"
      title="settings.privacy.title"
      publicUrl={publisher.privacyUrl}
    />
  );
}

export function TermsOfUseScreen() {
  return (
    <LegalDocument
      kind="terms"
      title="settings.terms.title"
      publicUrl={publisher.termsUrl}
    />
  );
}
