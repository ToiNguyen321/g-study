import { CatalogTopicPicker } from '../topic-picker';
import { learningTopicLabel } from '@/presentation/features/learning/topic-label';
import { useState } from 'react';
import type { ContentStatus } from '@/domain/remote-updates/catalog';
import { ChoiceChip } from '@/presentation/components/choice-chip';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { ScrollView, View } from 'react-native';
import { translate } from '@/locales/i18n';
import { styles } from './styles';
/** Popup draft applies atomically. Level stays on the route; topic selection is optional inside this popup. */
export function CatalogFilterForm({
  status,
  topic,
  topics,
  nameSort,
  onApply,
}: {
  status: ContentStatus | null;
  topic: string | null;
  topics: string[];
  nameSort: boolean;
  onApply: (
    status: ContentStatus | null,
    nameSort: boolean,
    topic: string | null,
  ) => void;
}) {
  const [draftStatus, setStatus] = useState(status),
    [draftSort, setSort] = useState(nameSort),
    [draftTopic, setTopic] = useState(topic),
    [choosingTopic, setChoosingTopic] = useState(false);
  const labels = {
    downloaded: 'updates.downloaded',
    missing: 'updates.new',
    update: 'updates.updated',
  } as const;
  if (choosingTopic)
    return (
      <CatalogTopicPicker
        topics={topics}
        selected={draftTopic}
        onBack={() => setChoosingTopic(false)}
        onSelect={value => {
          setTopic(value);
          setChoosingTopic(false);
        }}
      />
    );
  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      <Block gap="lg">
        <Text t18n="learning.topic" variant="cardTitle" />
        <Button
          variant="outline"
          text={
            draftTopic
              ? learningTopicLabel(draftTopic)
              : translate('downloads.allTopics')
          }
          onPress={() => setChoosingTopic(true)}
          testID="catalog.filter.topics"
        />
        <Text t18n="catalog.downloadStatus" variant="cardTitle" />
        <View style={styles.choices}>
          {([null, 'downloaded', 'missing', 'update'] as const).map(value => (
            <ChoiceChip
              key={value ?? 'all'}
              label={translate(value ? labels[value] : 'updates.all')}
              selected={draftStatus === value}
              onPress={() => setStatus(value)}
              testID={`learning.status.${value ?? 'all'}`}
            />
          ))}
        </View>
        <Text t18n="catalog.sortTitle" variant="cardTitle" />
        <View style={styles.choices}>
          {[false, true].map(value => (
            <ChoiceChip
              key={String(value)}
              label={translate(
                value ? 'downloads.nameSort' : 'downloads.editorialSort',
              )}
              selected={draftSort === value}
              onPress={() => setSort(value)}
            />
          ))}
        </View>
        <Button
          t18n="catalog.applyFilters"
          onPress={() => onApply(draftStatus, draftSort, draftTopic)}
          testID="catalog.filters.apply"
        />
      </Block>
    </ScrollView>
  );
}
