import { TranslationWorkbench } from '@/presentation/features/offline-translation/workbench';
import { useNavigation } from '@react-navigation/native';
import { Linking } from 'react-native';

import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { TranslationModelCard } from '@/presentation/features/offline-translation/model-card';

/** Owner destination for SDK-managed translation models; core study needs no setup. */
export function OfflineTranslationScreen() {
  const navigation = useNavigation();
  return (
    <>
      <Header titleKey="offlineTranslation.title" onBack={navigation.goBack} />
      <ScreenWrapper
        scroll
        keyboardAware
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="offlineTranslation.screen"
      >
        <Block gap="md">
          <TranslationWorkbench />
          <TranslationModelCard />
          <Text t18n="offlineTranslation.googleDescription" tone="secondary" />
          <Text
            t18n="offlineTranslation.disclaimer"
            tone="secondary"
            variant="bodySmall"
          />
          <Button
            t18n="offlineTranslation.aboutGoogle"
            variant="outline"
            onPress={() => {
              void Linking.openURL('https://cloud.google.com/translate').catch(
                () => {},
              );
            }}
          />
        </Block>
      </ScreenWrapper>
    </>
  );
}
