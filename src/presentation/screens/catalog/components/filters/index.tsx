import { styles } from '../../styles';
import { ScrollView } from 'react-native';
import type { LearningLevel } from '@/domain/learning/content';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';

/** Independent filter controls; no repository or navigation ownership. */
export function CatalogFilters({
  levels,
  level,
  onLevel,
  topics,
  topic,
  onTopic,
  onReset,
}: {
  levels: readonly LearningLevel[];
  level: LearningLevel | null;
  onLevel: (v: LearningLevel | null) => void;
  topics: string[];
  topic: string | null;
  onTopic: (v: string | null) => void;
  onReset: () => void;
}) {
  return (
    <Block gap="sm">
      <ScrollView
        horizontal
        contentContainerStyle={styles.filterRow}
        automaticallyAdjustsScrollIndicatorInsets={false}
        keyboardShouldPersistTaps="handled"
      >
        <Button
          t18n="learning.all"
          variant={!level ? 'secondary' : 'outline'}
          onPress={() => onLevel(null)}
        />
        {levels.map(l => (
          <Button
            key={l}
            text={l}
            selected={l === level}
            variant={l === level ? 'secondary' : 'outline'}
            onPress={() => onLevel(l)}
          />
        ))}
      </ScrollView>
      <ScrollView
        horizontal
        contentContainerStyle={styles.filterRow}
        automaticallyAdjustsScrollIndicatorInsets={false}
        keyboardShouldPersistTaps="handled"
      >
        <Button
          t18n="learning.allTopics"
          variant={!topic ? 'secondary' : 'outline'}
          onPress={() => onTopic(null)}
        />
        {topics.map(t => (
          <Button
            key={t}
            text={t}
            variant={t === topic ? 'secondary' : 'outline'}
            onPress={() => onTopic(t)}
          />
        ))}
      </ScrollView>
      <Button
        t18n="learning.reset"
        variant="outline"
        onPress={onReset}
        testID="learning.catalog.filters.reset"
      />
    </Block>
  );
}
