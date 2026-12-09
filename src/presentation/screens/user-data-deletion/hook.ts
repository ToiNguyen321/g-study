import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useUserDataDeletion } from '@/app/user-data-deletion-provider';
import { translate } from '@/locales/i18n';

/** Native confirmation follows the existing restore flow; stale callbacks after Back/unmount cannot start deletion. */
export function useUserDataDeletionScreen() {
  const request = useUserDataDeletion();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const confirmation = useRef<object | null>(null);
  useEffect(
    () => () => {
      confirmation.current = null;
    },
    [focused],
  );
  return {
    goBack: navigation.goBack,
    openBackup: () => navigation.navigate('BackupRestore'),
    confirm() {
      if (!focused || confirmation.current) return;
      const token = {};
      confirmation.current = token;
      const cancel = () => {
        if (confirmation.current === token) confirmation.current = null;
      };
      Alert.alert(
        translate('userData.confirmTitle'),
        translate('userData.confirmDescription'),
        [
          {
            text: translate('common.cancel'),
            style: 'cancel',
            onPress: cancel,
          },
          {
            text: translate('userData.confirmAction'),
            style: 'destructive',
            onPress: () => {
              if (confirmation.current !== token) return;
              cancel();
              request();
            },
          },
        ],
        { cancelable: true, onDismiss: cancel },
      );
    },
  };
}
