import { useState } from 'react';
import { Linking } from 'react-native';

import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';

/** Keep resource and privacy details available without crowding the translation workflow. */
export function TranslationInformation() {
  const [expanded, setExpanded] = useState(false);
  return (
    <Block gap="md">
      <Button
        t18n={
          expanded
            ? 'offlineTranslation.hideInformation'
            : 'offlineTranslation.information'
        }
        variant="ghost"
        onPress={() => setExpanded(value => !value)}
        testID="offlineTranslation.information"
      />
      {expanded && (
        <Block gap="md" testID="offlineTranslation.information.content">
          <Text
            t18n="offlineTranslation.googleDescription"
            tone="secondary"
            variant="bodySmall"
          />
          <Text
            t18n="offlineTranslation.sizeEstimate"
            tone="secondary"
            variant="bodySmall"
          />
          <Text
            t18n="offlineTranslation.telemetry"
            tone="secondary"
            variant="bodySmall"
          />
          <Text
            t18n="offlineTranslation.disclaimer"
            tone="secondary"
            variant="bodySmall"
          />
          <Button
            t18n="offlineTranslation.aboutGoogle"
            variant="ghost"
            onPress={() => {
              Linking.openURL('https://cloud.google.com/translate').catch(
                () => {},
              );
            }}
          />
        </Block>
      )}
    </Block>
  );
}
