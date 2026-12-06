import { useState } from 'react';
import { View } from 'react-native';
import { learningLevels } from '@/domain/learning/content';
import type { LearningLevel } from '@/domain/learning/content';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { SearchBar } from '@/presentation/components/search-bar';
import { Text } from '@/presentation/components/text';
import { CatalogFilters } from '../filters';
import { styles } from './styles';

/** Disclosure owns only its visibility; query/level/topic stay in the catalog model when collapsed. */
export function CatalogToolbar({
  query,
  onQuery,
  level,
  onLevel,
  topics,
  topic,
  onTopic,
  onReset,
}: {
  query: string;
  onQuery: (value: string) => void;
  level: LearningLevel | null;
  onLevel: (value: LearningLevel | null) => void;
  topics: string[];
  topic: string | null;
  onTopic: (value: string | null) => void;
  onReset: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Block gap="md">
      <Block gap="xs">
        <Text
          t18n="learning.discoverTitle"
          variant="sectionTitle"
          accessibilityRole="header"
        />
      </Block>
      <SearchBar
        labelKey="learning.search"
        value={query}
        onChangeText={onQuery}
        testID="learning.catalog.search"
        clearTestID="learning.catalog.clearSearch"
        clearLabelKey="library.clearSearch"
      />
      <View style={styles.toolbar}>
        <View style={styles.summary}>
          <Text variant="bodySmall" tone="secondary">{`${
            level ?? translate('learning.allLevels')
          } · ${topic ?? translate('learning.allTopics')}`}</Text>
        </View>
        <Button
          t18n={expanded ? 'learning.hideFilters' : 'learning.filterOptions'}
          icon={<Icon name="filter" tone="action" size="sm" />}
          variant="outline"
          onPress={() => setExpanded(value => !value)}
          testID="learning.catalog.filters"
        />
      </View>
      {expanded && (
        <View style={styles.panel}>
          <CatalogFilters
            levels={learningLevels}
            level={level}
            onLevel={onLevel}
            topics={topics}
            topic={topic}
            onTopic={onTopic}
            onReset={onReset}
          />
        </View>
      )}
    </Block>
  );
}
