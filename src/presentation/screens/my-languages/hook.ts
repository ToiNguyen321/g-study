import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';

import {
  useLocalWorkspace,
  useLocalWorkspaceActions,
} from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import { resolveLearningLanguage } from '@/domain/services/language-capabilities';
import { translate } from '@/locales/i18n';
import { useProfileSwitch } from '@/presentation/hooks/use-profile-switch';

type Profile = LocalWorkspace['languageProfile'] & { archived: boolean };

/** Coordinates profile management; writes are serialized until the database commits. */
export function useMyLanguagesViewModel() {
  const { profile, languageProfile, settings } = useLocalWorkspace();
  const { publishWorkspace, updateLanguageProfile } =
    useLocalWorkspaceActions();
  const navigation = useNavigation();
  const switchProfile = useProfileSwitch();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [existing, setExisting] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [adding, setAdding] = useState(false);
  const [addExplanation, setAddExplanation] = useState<'vi' | 'en'>('vi');
  const [goal, setGoal] = useState('');
  const [locale, setLocale] = useState('en-US');
  const [voice, setVoice] = useState<string | null>(null);
  const pending = useRef(false);
  const mounted = useRef(true);
  const dirty =
    editing !== null &&
    (goal !== String(editing.dailyReviewGoal) ||
      locale !== editing.locale ||
      voice !== editing.preferredVoice);
  usePreventRemove(dirty, ({ data }) => {
    Alert.alert(
      translate('profiles.discardTitle'),
      translate('profiles.discardMessage'),
      [
        { text: translate('profiles.cancel'), style: 'cancel' },
        {
          text: translate('profiles.discard'),
          style: 'destructive',
          onPress: () => {
            setEditing(null);
            navigation.dispatch(data.action);
          },
        },
      ],
    );
  });
  const refresh = useCallback(async () => {
    const result = await localApp.listLanguageProfiles(profile.id);
    if (!mounted.current) return;
    setLoading(false);
    setError(result.kind === 'left');
    if (result.kind === 'right') setProfiles(result.value);
  }, [profile.id]);
  useEffect(() => {
    mounted.current = true;
    refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);
  function confirmSwitch(id: string) {
    Alert.alert(
      translate('profiles.confirmTitle'),
      translate('profiles.confirmMessage'),
      [
        { text: translate('profiles.cancel'), style: 'cancel' },
        {
          text: translate('profiles.confirm'),
          onPress: () => {
            switchProfile(id).then(success => {
              if (!success && mounted.current) setError(true);
            });
          },
        },
      ],
    );
  }
  async function archive(id: string, archived: boolean) {
    if (pending.current) return;
    pending.current = true;
    if (archived && id === languageProfile.id) {
      try {
        await localApp.stopProfilePlayback();
      } catch {
        pending.current = false;
        if (mounted.current) setError(true);
        return;
      }
    }
    const result = await localApp.setLanguageProfileArchived(
      profile.id,
      id,
      archived,
    );
    pending.current = false;
    if (result.kind === 'left') {
      if (mounted.current) setError(true);
    } else if (result.value.languageProfile.id !== languageProfile.id)
      publishWorkspace(result.value);
    else if (mounted.current) await refresh();
  }
  function requestArchive(id: string, archived: boolean) {
    if (!archived || id !== languageProfile.id) {
      archive(id, archived);
      return;
    }
    Alert.alert(
      translate('profiles.confirmTitle'),
      translate('profiles.confirmMessage'),
      [
        { text: translate('profiles.cancel'), style: 'cancel' },
        {
          text: translate('profiles.confirm'),
          onPress: () => {
            archive(id, true);
          },
        },
      ],
    );
  }
  async function add() {
    if (pending.current) return;
    if (addExplanation !== 'vi') {
      setError(true);
      return;
    }
    const alreadyExists = profiles.some(
      item => item.targetLanguage === 'en' && item.explanationLanguage === 'vi',
    );
    pending.current = true;
    const result = await localApp.createLanguageProfile(profile.id, 'en', 'vi');
    pending.current = false;
    if (!mounted.current) return;
    if (result.kind === 'left') setError(true);
    else {
      setExisting(alreadyExists);
      setAdding(false);
      await refresh();
    }
  }
  async function save() {
    const value = Number(goal);
    if (
      !editing ||
      pending.current ||
      !Number.isInteger(value) ||
      value < 1 ||
      value > 100
    ) {
      setError(true);
      return;
    }
    pending.current = true;
    const result = await localApp.updateLearningPreferences(
      { id: editing.id, ownerId: profile.id },
      {
        dailyReviewGoal: value,
        locale,
        preferredVoice: voice,
      },
    );
    pending.current = false;
    if (!mounted.current) return;
    if (result.kind === 'left') setError(true);
    else {
      updateLanguageProfile(result.value);
      setEditing(null);
      setError(false);
      await refresh();
    }
  }
  return {
    profiles,
    loading,
    error,
    existing,
    activeId: languageProfile.id,
    canArchiveActive: profiles.some(
      item =>
        item.id !== languageProfile.id &&
        !item.archived &&
        resolveLearningLanguage(item.targetLanguage),
    ),
    goBack: () => navigation.goBack(),
    confirmSwitch,
    archive: requestArchive,
    add,
    editing,
    adding,
    addExplanation,
    setAddExplanation,
    openAdd: () => {
      setAdding(true);
      setExisting(false);
      setError(false);
      setAddExplanation(settings.primaryLanguage === 'en' ? 'en' : 'vi');
    },
    cancelAdd: () => setAdding(false),
    goal,
    setGoal,
    locale,
    setLocale,
    voice,
    setVoice,
    save,
    edit: (item: Profile) => {
      setEditing(item);
      setGoal(String(item.dailyReviewGoal));
      setLocale(item.locale);
      setVoice(item.preferredVoice);
      setError(false);
    },
    cancelEdit: () => {
      if (!dirty) {
        setEditing(null);
        return;
      }
      Alert.alert(
        translate('profiles.discardTitle'),
        translate('profiles.discardMessage'),
        [
          { text: translate('profiles.cancel'), style: 'cancel' },
          {
            text: translate('profiles.discard'),
            style: 'destructive',
            onPress: () => setEditing(null),
          },
        ],
      );
    },
  };
}
