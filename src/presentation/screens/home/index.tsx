import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

export function HomeScreen() {
  return (
    <ScreenWrapper
      scroll
      safeAreaEdges={['left', 'right']}
      testID="home.screen.root"
    >
      <Text t18n="home.welcome" variant="display" />
    </ScreenWrapper>
  );
}
