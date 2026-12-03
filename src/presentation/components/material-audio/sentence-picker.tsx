import { useState } from 'react';

import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';

/** Uses sentence numbers directly so long articles do not need a second rendered text list. */
export function SentencePicker({
  initial,
  total,
  onPick,
}: {
  initial: number;
  total: number;
  onPick: (index: number) => void;
}) {
  const [value, setValue] = useState(String(initial));
  const number = Number(value);
  const valid = /^\d+$/.test(value) && number >= 1 && number <= total;
  return (
    <Block gap="sm">
      <Text tone="secondary" variant="caption">
        {`${translate('reader.audio.material.sentenceRange')} 1–${total}`}
      </Text>
      <Input
        labelKey="reader.audio.material.sentenceNumber"
        value={value}
        keyboardType="number-pad"
        maxLength={String(total).length}
        onChangeText={setValue}
        testID="reader.audio.material.sentence.input"
      />
      <Button
        t18n="reader.audio.material.jump"
        disabled={!valid}
        onPress={() => onPick(number - 1)}
        testID="reader.audio.material.sentence.submit"
      />
    </Block>
  );
}
