import { useEffect, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import { resolveLearningLanguage } from '@/domain/services/language-capabilities';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Loading } from '@/presentation/components/loading';
import { Text } from '@/presentation/components/text';
import { useProfileSwitch } from '@/presentation/hooks/use-profile-switch';
import { languagePairLabel } from '@/presentation/utils/language-label';

type Profile = LocalWorkspace['languageProfile'] & { archived: boolean };

/** Lists active profiles in the Today sheet and switches only after playback stops. */
export function ProfileSwitcher({
  onClose,
  onManage,
}: {
  onClose: () => void;
  onManage: () => void;
}) {
  const { profile, languageProfile } = useLocalWorkspace();
  const switchProfile = useProfileSwitch();
  const [items, setItems] = useState<Profile[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    localApp.listLanguageProfiles(profile.id).then(result => {
      if (!active) return;
      if (result.kind === 'left') setError(true);
      else setItems(result.value.filter(item => !item.archived));
    });
    return () => {
      active = false;
    };
  }, [profile.id]);
  return (
    <Block gap="md">
      {items === null && !error && <Loading />}
      {items?.map(item => (
        <Button
          key={item.id}
          text={languagePairLabel(
            item.targetLanguage,
            item.explanationLanguage,
          )}
          selected={item.id === languageProfile.id}
          variant={item.id === languageProfile.id ? 'secondary' : 'outline'}
          disabled={!resolveLearningLanguage(item.targetLanguage)}
          onPress={() => {
            switchProfile(item.id).then(success => {
              if (success) onClose();
              else setError(true);
            });
          }}
          testID={`profile.choose.${item.id}`}
        />
      ))}
      {items?.length === 0 && <Text t18n="profiles.empty" />}
      {error && (
        <Text t18n="profiles.error" tone="error" accessibilityRole="alert" />
      )}
      <Button
        t18n="profiles.manage"
        variant="outline"
        onPress={onManage}
        testID="profile.manage"
      />
    </Block>
  );
}
