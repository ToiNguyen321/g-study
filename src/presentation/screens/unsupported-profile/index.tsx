import { useState } from 'react';
import {
  useLocalWorkspace,
  useLocalWorkspaceActions,
} from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

/** Recovery changes the active profile only after an explicit user action. */
export function UnsupportedProfileScreen() {
  const { settings } = useLocalWorkspace();
  const { reloadWorkspace } = useLocalWorkspaceActions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const recover = async () => {
    if (busy) return;
    setBusy(true);
    const result = await localApp.activateEnglishProfile(settings);
    if (result.kind === 'right') {
      const next = await reloadWorkspace();
      setError(next.kind === 'left');
    } else setError(true);
    setBusy(false);
  };
  return (
    <ScreenWrapper scroll>
      <Block gap="lg">
        <Text t18n="onboarding.unsupported" />
        <Text t18n="onboarding.recoveryDescription" tone="secondary" />
        {error && <Text t18n="onboarding.recoveryError" tone="error" />}
        <Button
          t18n="onboarding.recovery"
          loading={busy}
          onPress={() => {
            void recover();
          }}
        />
      </Block>
    </ScreenWrapper>
  );
}
