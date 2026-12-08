import { studyActivity } from '@/di/study-activity';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  useLocalWorkspace,
  useLocalWorkspaceActions,
} from '@/app/local-workspace-provider';
import { studyReminders } from '@/di/study-reminders';
import { localApp } from '@/di/local-app';
import type {
  BackupError,
  ValidatedBackupPackage,
} from '@/domain/entities/backup/backup';
import { useBackup } from '@/presentation/hooks/use-backup';
import { translate } from '@/locales/i18n';

type BusyState = 'export' | 'pick' | 'restore' | null;

/** Owns backup jobs and requires an explicit popup action before replacing study data. */
export function useBackupRestoreViewModel() {
  const backup = useBackup();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const { profile, languageProfile, settings } = useLocalWorkspace();
  const { reloadWorkspace } = useLocalWorkspaceActions();
  const [busy, setBusy] = useState<BusyState>(null);
  const [error, setError] = useState<BackupError | null>(null);
  const [statusMessageKey, setStatusMessageKey] = useState<
    'backup.exportSuccess' | 'backup.restoreSuccess' | null
  >(null);
  const [pendingIncompleteExport, setPendingIncompleteExport] = useState(false);
  const [pickedPackage, setPickedPackage] =
    useState<ValidatedBackupPackage | null>(null);
  const confirmation = useRef<object | null>(null);
  const inFlight = useRef(false);
  useEffect(
    () => () => {
      // Native alert callbacks can outlive this screen or the selected workspace.
      confirmation.current = null;
    },
    [focused, backup, profile.id, languageProfile.id],
  );

  async function runExport(allowIncomplete: boolean) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy('export');
    setError(null);
    setStatusMessageKey(null);
    setPendingIncompleteExport(false);
    try {
      try {
        await studyActivity.flush();
      } catch {
        setError({ code: 'storage' });
        return;
      }
      const result = await backup.exportArchive(allowIncomplete);
      if (result.kind === 'left') {
        if (result.error.code === 'incompleteExport' && !allowIncomplete) {
          setPendingIncompleteExport(true);
          return;
        }
        setError(result.error);
        return;
      }
      if (result.value.exported) {
        setStatusMessageKey('backup.exportSuccess');
      }
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  async function pickBackup() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy('pick');
    setError(null);
    setStatusMessageKey(null);
    confirmation.current = null;
    try {
      const result = await backup.pickAndInspect();
      if (result.kind === 'left') {
        setPickedPackage(null);
        setError(result.error);
        return;
      }
      if (result.value !== null) {
        setPickedPackage(result.value);
      }
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  async function commitRestore() {
    if (inFlight.current || !pickedPackage) return;
    inFlight.current = true;
    setBusy('restore');
    setError(null);
    setStatusMessageKey(null);
    let restoredScope = false;
    try {
      // Device-local reminders must remain off after restore, even when restored owner IDs match.
      try {
        await studyActivity.suspend();
        await studyReminders.disableForRestore();
      } catch {
        setError({ code: 'storage' });
        return;
      }
      const result = await backup.restorePackage(pickedPackage);
      const widgetService =
        typeof localApp.widgets === 'function'
          ? localApp.widgets(
              { ownerId: profile.id, languageProfileId: languageProfile.id },
              settings.uiLocale,
            )
          : null;
      if (result.kind === 'left') {
        await widgetService?.handleRestore('failure').catch(() => {});
        setError(result.error);
        return;
      }
      const reloaded = await reloadWorkspace();
      if (reloaded.kind === 'right') {
        studyActivity.setScope({
          ownerId: reloaded.value.profile.id,
          languageProfileId: reloaded.value.languageProfile.id,
        });
        restoredScope = true;
      }
      await widgetService?.handleRestore('success').catch(() => {});
      await widgetService?.publishSnapshot().catch(() => {});
      setPickedPackage(null);
      setStatusMessageKey('backup.restoreSuccess');
    } finally {
      if (!restoredScope)
        studyActivity.setScope({
          ownerId: profile.id,
          languageProfileId: languageProfile.id,
        });
      inFlight.current = false;
      setBusy(null);
    }
  }

  function requestRestore() {
    if (!focused || !pickedPackage || inFlight.current || confirmation.current)
      return;
    const token = {};
    confirmation.current = token;
    const cancel = () => {
      if (confirmation.current === token) confirmation.current = null;
    };
    Alert.alert(
      translate('backup.confirmTitle'),
      translate('backup.confirmDescription'),
      [
        { text: translate('common.cancel'), style: 'cancel', onPress: cancel },
        {
          text: translate('backup.confirmAction'),
          style: 'destructive',
          onPress: () => {
            if (confirmation.current !== token) return;
            cancel();
            return commitRestore();
          },
        },
      ],
      { cancelable: true, onDismiss: cancel },
    );
  }

  return {
    busy,
    error,
    statusMessageKey,
    pendingIncompleteExport,
    pickedPackage,
    startExport: () => runExport(false),
    confirmIncompleteExport: () => runExport(true),
    cancelIncompleteExport: () => setPendingIncompleteExport(false),
    pickBackup,
    requestRestore,
    goBack: navigation.goBack,
  };
}
