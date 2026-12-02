import { SafeAreaView } from 'react-native-safe-area-context';
import { withUnistyles } from 'react-native-unistyles';

/** Keeps styles reactive on SafeAreaView's native component. */
export const ThemedSafeAreaView = withUnistyles(SafeAreaView);
