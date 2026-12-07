import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { Alert } from 'react-native';
import { translate } from '@/locales/i18n';

/** Prompts on native Back or gesture when the form has an unsaved draft. */
export function useDiscardSettings(dirty: boolean, saving: boolean) {
  const navigation = useNavigation();

  usePreventRemove(dirty || saving, ({ data }) => {
    if (saving) return;
    Alert.alert(
      translate('settings.discard.title'),
      translate('settings.discard.description'),
      [
        { text: translate('common.continueEditing'), style: 'cancel' },
        {
          text: translate('library.editor.discard'),
          style: 'destructive',
          onPress: () => navigation.dispatch(data.action),
        },
      ],
    );
  });

  return navigation.goBack;
}
