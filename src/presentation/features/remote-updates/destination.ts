import type { NavigationContainerRef } from '@react-navigation/native';
import type { UpdateNotice } from '@/domain/remote-updates/notices';

/** Only local typed destinations are allowed. Mixed notices and news stay in the durable inbox. */
export function openUpdateDestination(
  navigation: Pick<
    NavigationContainerRef<ReactNavigation.RootParamList>,
    'navigate'
  >,
  kind: UpdateNotice['kind'] | null,
) {
  if (kind === 'app') navigation.navigate('UpdateSettings');
  else if (kind === 'learning-content')
    navigation.navigate('Tabs', {
      screen: 'Library',
      params: { discover: true },
    });
  else navigation.navigate('UpdateNotifications');
}
