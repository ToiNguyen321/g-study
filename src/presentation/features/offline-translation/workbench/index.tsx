import { useState } from 'react';

import { offlineTranslationInputLimit } from '@/domain/services/offline-translation';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';
import { OfflineTranslationPreview } from '../preview';

/** Local phrase translation from the existing resource screen. Typing/switching
 * direction only changes the draft; ML Kit runs on the explicit translate action.
 */
export function TranslationWorkbench() {
  const [reverse, setReverse] = useState(false);
  const [text, setText] = useState('');
  return (
    <Card testID="offlineTranslation.workbench">
      <Block gap="sm">
        <Text t18n="offlineLanguage.translatePhrase" variant="cardTitle" />
        <Block gap="sm">
          <Button
            t18n="translation.forward"
            variant={reverse ? 'outline' : 'secondary'}
            selected={!reverse}
            onPress={() => setReverse(false)}
            testID="offlineTranslation.workbench.forward"
          />
          <Button
            t18n="translation.reverse"
            variant={reverse ? 'secondary' : 'outline'}
            selected={reverse}
            onPress={() => setReverse(true)}
            testID="offlineTranslation.workbench.reverse"
          />
        </Block>
        <Input
          labelKey="offlineLanguage.phraseInput"
          value={text}
          onChangeText={setText}
          multiline
          maxLength={offlineTranslationInputLimit}
          testID="offlineTranslation.workbench.input"
        />
        {!!text.trim() && (
          <OfflineTranslationPreview
            input={{
              text,
              sourceLanguage: reverse ? 'vi' : 'en',
              targetLanguage: reverse ? 'en' : 'vi',
            }}
            testID="offlineTranslation.workbench.result"
          />
        )}
      </Block>
    </Card>
  );
}
