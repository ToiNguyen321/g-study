import { Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Text } from '@/presentation/components/text';
import { Icon } from '@/presentation/components/icon';
import { translate } from '@/locales/i18n';
import { useUpdateNotices } from '../use-notices';
import { styles } from './styles';

export function UpdateHeaderActions() {
  const navigation = useNavigation();
  const { unread } = useUpdateNotices();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${translate(
          'updates.notifications',
        )}: ${unread} ${translate('updates.unread')}`}
        style={styles.bell}
        onPress={() => navigation.navigate('UpdateNotifications')}
        testID="home.notifications"
      >
        <Icon name="bell" />
        {unread > 0 && <Text variant="caption">{unread}</Text>}
      </Pressable>
    </View>
  );
}
