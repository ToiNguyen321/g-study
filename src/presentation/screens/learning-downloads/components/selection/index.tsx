import { Pressable, View } from 'react-native';
import type {
  CatalogEntry,
  ContentSelection,
} from '@/domain/remote-updates/catalog';
import { learningLevels } from '@/domain/learning/content';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { Icon } from '@/presentation/components/icon';
import { translate } from '@/locales/i18n';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { learningTopicLabel } from '@/presentation/features/learning/topic-label';
import { DownloadChoiceRow } from '../choice-row';
import { DownloadTopicOptions } from '../topic-options';
import { styles } from './styles';

/** Grouped checklist: the manager owns level/kind/topic selection; popup owns only its scroll viewport. */
export function DownloadSelection({
  selection,
  entries,
  onChange,
}: {
  selection: ContentSelection;
  entries: CatalogEntry[];
  onChange: (value: ContentSelection) => void;
}) {
  const overlays = useOverlays(),
    topics = [...new Set(entries.flatMap(i => i.topicIds))];
  const topicLabel = selection.topics.length
    ? selection.topics.map(learningTopicLabel).join(', ')
    : translate('downloads.allTopics');
  function openTopics() {
    overlays.showPopup(
      ({ dismiss }) => (
        <DownloadTopicOptions
          topics={topics}
          selected={selection.topics}
          onSelect={topic => {
            onChange({ ...selection, topics: topic ? [topic] : [] });
            dismiss();
          }}
        />
      ),
      { titleKey: 'learning.topic', height: '70%', scroll: false },
    );
  }
  return (
    <Block gap="lg">
      <Card>
        <Block gap="sm">
          <Text
            t18n="downloads.levels"
            variant="cardTitle"
            accessibilityRole="header"
          />
          {learningLevels.map(level => {
            const items = entries.filter(i => i.level === level),
              ready = items.filter(i => i.status === 'downloaded').length;
            return (
              <DownloadChoiceRow
                key={level}
                label={level}
                detail={`${ready}/${items.length} ${translate(
                  'downloads.alreadyOffline',
                )} · ${items.length - ready} ${translate(
                  'downloads.toDownload',
                )}`}
                selected={selection.levels.includes(level)}
                onPress={() =>
                  onChange({
                    ...selection,
                    levels: selection.levels.includes(level)
                      ? selection.levels.filter(l => l !== level)
                      : [...selection.levels, level],
                  })
                }
                testID={`downloads.level.${level}`}
              />
            );
          })}
          <View style={styles.actions}>
            <Button
              t18n="downloads.allLevels"
              variant="ghost"
              onPress={() =>
                onChange({ ...selection, levels: [...learningLevels] })
              }
              testID="downloads.allLevels"
            />
            <Button
              t18n="downloads.clear"
              variant="ghost"
              onPress={() => onChange({ ...selection, levels: [] })}
              testID="downloads.clear"
            />
          </View>
        </Block>
      </Card>
      <Card>
        <Block gap="sm">
          <Text
            t18n="downloads.contentType"
            variant="cardTitle"
            accessibilityRole="header"
          />
          {(['lesson', 'deck'] as const).map(kind => (
            <DownloadChoiceRow
              key={kind}
              label={translate(
                kind === 'lesson' ? 'learning.lessons' : 'learning.decks',
              )}
              selected={selection.kinds.includes(kind)}
              onPress={() =>
                onChange({
                  ...selection,
                  kinds: selection.kinds.includes(kind)
                    ? selection.kinds.filter(k => k !== kind)
                    : [...selection.kinds, kind],
                })
              }
              testID={`downloads.kind.${kind}`}
            />
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${translate('learning.topic')}: ${topicLabel}`}
            onPress={openTopics}
            testID="downloads.topics"
            style={styles.topic}
          >
            <View style={styles.topicCopy}>
              <Text t18n="learning.topic" variant="label" />
              <Text tone="secondary" variant="bodySmall">
                {topicLabel}
              </Text>
            </View>
            <Icon name="chevronRight" size="xs" tone="muted" />
          </Pressable>
        </Block>
      </Card>
    </Block>
  );
}
