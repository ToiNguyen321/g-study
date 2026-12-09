import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Text } from '@/presentation/components/text';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { SearchBar } from '@/presentation/components/search-bar';
import { useDebouncedSearch } from '@/presentation/hooks/use-debounced-search';
import { learningTopicLabel } from '@/presentation/features/learning/topic-label';
import { translate } from '@/locales/i18n';
import { styles } from './styles';

/** Popup subview owns one virtualized viewport; returning keeps the parent filter draft intact. */
export function CatalogTopicPicker({
  topics,
  selected,
  onSelect,
  onBack,
}: {
  topics: string[];
  selected: string | null;
  onSelect: (topic: string | null) => void;
  onBack: () => void;
}) {
  const [query, setQuery] = useState('');
  const search = useDebouncedSearch(query).trim().toLocaleLowerCase();
  const options = topics.filter(t =>
    learningTopicLabel(t).toLocaleLowerCase().includes(search),
  );
  function row(topic: string | null) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: topic === selected }}
        accessibilityLabel={
          topic ? learningTopicLabel(topic) : translate('downloads.allTopics')
        }
        style={styles.row}
        onPress={() => onSelect(topic)}
        testID={`catalog.filter.topic.${topic ?? 'all'}`}
      >
        <View style={styles.label}>
          <Text>
            {topic
              ? learningTopicLabel(topic)
              : translate('downloads.allTopics')}
          </Text>
        </View>
        {topic === selected && <Icon name="check" tone="action" size="sm" />}
      </Pressable>
    );
  }
  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <IconButton
          icon="back"
          labelKey="common.back"
          onPress={onBack}
          testID="catalog.filter.topics.back"
        />
        <Text t18n="learning.topic" variant="cardTitle" />
      </View>
      <SearchBar
        value={query}
        onChangeText={setQuery}
        labelKey="catalog.topicSearch"
        testID="catalog.filter.topicSearch"
      />
      <FlatList
        data={options}
        keyExtractor={t => t}
        testID="catalog.filter.topicList"
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={row(null)}
        renderItem={({ item }) => row(item)}
        ListEmptyComponent={<Text t18n="learning.noMatches" tone="secondary" />}
      />
    </View>
  );
}
