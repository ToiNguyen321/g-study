import { useNavigation } from '@react-navigation/native';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { CatalogContent } from './index';
/** Stack entry for Home links; Library renders the same feature within its discover scope. */
export function CatalogScreen() {
  const navigation = useNavigation();
  return (
    <>
      <Header titleKey="learning.explore" onBack={navigation.goBack} />
      <ScreenWrapper
        padding="none"
        contentWidth="full"
        safeAreaEdges={['left', 'right', 'bottom']}
      >
        <CatalogContent />
      </ScreenWrapper>
    </>
  );
}
