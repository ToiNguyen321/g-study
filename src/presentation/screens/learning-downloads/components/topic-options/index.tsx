import { FlatList } from 'react-native';
import { DownloadChoiceRow } from '../choice-row';
import { learningTopicLabel } from '@/presentation/features/learning/topic-label';
import { translate } from '@/locales/i18n';
/** The popup opts out of its outer ScrollView; this list owns the sole vertical viewport. */
export function DownloadTopicOptions({
  topics,
  selected,
  onSelect,
}: {
  topics: string[];
  selected: string[];
  onSelect: (topic: string | null) => void;
}) {
  return (
    <FlatList
      testID="downloads.topicList"
      data={topics}
      keyExtractor={id => id}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <DownloadChoiceRow
          label={translate('downloads.allTopics')}
          selected={!selected.length}
          onPress={() => onSelect(null)}
          testID="downloads.topic.all"
        />
      }
      renderItem={({ item }) => (
        <DownloadChoiceRow
          label={learningTopicLabel(item)}
          selected={selected.includes(item)}
          onPress={() => onSelect(item)}
          testID={`downloads.topic.${item}`}
        />
      )}
    />
  );
}
