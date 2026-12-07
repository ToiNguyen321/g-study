import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';

import type { LessonDefinition } from '@/domain/learning/content';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';

/** Shows the catalog translation and comprehension quiz at the end of a reading. */
export function CatalogReaderFooter({
  materialId,
  translations,
}: {
  materialId: string;
  translations: LessonDefinition['translations'];
}) {
  const navigation = useNavigation();
  const [show, setShow] = useState(false);

  return (
    <Card>
      <Block gap="md">
        <Button
          t18n="learning.showTranslation"
          variant="outline"
          selected={show}
          onPress={() => setShow(value => !value)}
        />
        {show &&
          translations.map(item => (
            <Text key={item.start}>{item.translationVi}</Text>
          ))}
        <Button
          t18n="learning.readQuiz"
          onPress={() => navigation.navigate('LessonQuiz', { materialId })}
          testID="learning.reader.quiz"
        />
      </Block>
    </Card>
  );
}
