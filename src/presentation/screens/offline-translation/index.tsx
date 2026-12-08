import { TranslationWorkbench } from '@/presentation/features/offline-translation/workbench';
import { useNavigation } from '@react-navigation/native';

import { Block } from '@/presentation/components/block';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { TranslationModelCard } from '@/presentation/features/offline-translation/model-card';

import { TranslationInformation } from './components/translation-information';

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
          <TranslationInformation />
        </Block>
      </ScreenWrapper>
    </>
  );
}
