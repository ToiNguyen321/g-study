import { useState } from 'react';

import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';

/** A single offline legal document without a library inventory or source links.
 * Preserve original copyright/NOTICE text; only the navigation list is hidden.
 */
export function LicenseNotices() {
  const [expanded, setExpanded] = useState(false);
  // Load the original notices only when requested, keeping startup evaluation light.
  const notices: Record<string, string> | null = expanded
    ? require('@/assets/legal/texts.json')
    : null;

  return (
    <Block gap="sm">
      <Button
        t18n={
          expanded
            ? 'settings.about.hideLicenses'
            : 'settings.about.showLicenses'
        }
        variant="outline"
        testID="settings.about.licenses.toggle"
        onPress={() => setExpanded(value => !value)}
      />
      {notices && (
        <Block gap="lg" testID="settings.about.license.content">
          {Object.entries(notices).map(([id, content]) => (
            <Text key={id} variant="bodySmall">
              {content}
            </Text>
          ))}
        </Block>
      )}
    </Block>
  );
}
