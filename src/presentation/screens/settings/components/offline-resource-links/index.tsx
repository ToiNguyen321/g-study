import type { ComponentProps } from 'react';
import { Fragment } from 'react';
import { View } from 'react-native';

import { resolveOfflineCapability } from '@/domain/offline-ai/capability';
import type { OfflineCapability } from '@/domain/offline-ai/capability';

import { SettingsLink } from '../settings-link';
import { styles } from '../../styles';

type ModelLink = ComponentProps<typeof SettingsLink> & {
  capability: OfflineCapability;
};

/** Renders existing resources and approved model routes. Owners supply local state and navigation. */
export function OfflineResourceLinks({
  openOfflineAudio,
  openOfflineDictionary,
  openLearningContent,
  models = [],
}: {
  openOfflineAudio: () => void;
  openOfflineDictionary: () => void;
  openLearningContent: () => void;
  models?: readonly ModelLink[];
}) {
  return (
    <>
      <SettingsLink
        title="settings.offline.audioTitle"
        description="settings.offline.audioDescription"
        icon="volume"
        onPress={openOfflineAudio}
        testID="settings.audio.offline"
      />
      <View style={styles.divider} />
      <SettingsLink
        title="dictionary.title"
        description="settings.offline.dictionaryDescription"
        icon="bookOpen"
        onPress={openOfflineDictionary}
        testID="settings.dictionary.offline"
      />
      <View style={styles.divider} />
      <SettingsLink
        title="learning.offlineContent"
        icon="bookOpen"
        onPress={openLearningContent}
        testID="settings.learning.content"
      />
      {models.map(({ capability, ...link }) => {
        if (!resolveOfflineCapability(capability).visible) return null;
        return (
          <Fragment key={link.testID}>
            <View style={styles.divider} />
            <SettingsLink {...link} />
          </Fragment>
        );
      })}
    </>
  );
}
