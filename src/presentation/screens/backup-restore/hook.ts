import { useNavigation } from '@react-navigation/native';
import { useRef, useState } from 'react';

import { useLocalWorkspaceActions } from '@/app/local-workspace-provider';
import type {
  BackupError,
  ValidatedBackupPackage,
} from '@/domain/entities/backup/backup';
import { useBackup } from '@/presentation/hooks/use-backup';

type BusyState = 'export' | 'pick' | 'restore' | null;

export function useBackupRestoreViewModel() {
  const backup = useBackup();
  const navigation = useNavigation();
  const { reloadWorkspace } = useLocalWorkspaceActions();
  const [busy, setBusy] = useState<BusyState>(null);
  const [error, setError] = useState<BackupError | null>(null);
  const [statusMessageKey, setStatusMessageKey] = useState<
    'backup.exportSuccess' | 'backup.restoreSuccess' | null
  >(null);
  const [pendingIncompleteExport, setPendingIncompleteExport] = useState(false);
  const [pickedPackage, setPickedPackage] =
    useState<ValidatedBackupPackage | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const inFlight = useRef(false);

  async function runExport(allowIncomplete: boolean) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy('export');
    setError(null);
    setStatusMessageKey(null);
    setPendingIncompleteExport(false);
    try {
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
    setConfirmRestore(false);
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
    setConfirmRestore(false);
    try {
      const result = await backup.restorePackage(pickedPackage);
      if (result.kind === 'left') {
        setError(result.error);
        return;
      }
      await reloadWorkspace();
      setPickedPackage(null);
      setStatusMessageKey('backup.restoreSuccess');
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  return {
    busy,
    error,
    statusMessageKey,
    pendingIncompleteExport,
    pickedPackage,
    confirmRestore,
    startExport: () => runExport(false),
    confirmIncompleteExport: () => runExport(true),
    cancelIncompleteExport: () => setPendingIncompleteExport(false),
    pickBackup,
    requestRestore: () => {
      if (pickedPackage && !busy) setConfirmRestore(true);
    },
    cancelRestore: () => setConfirmRestore(false),
    commitRestore,
    goBack: navigation.goBack,
  };
}
