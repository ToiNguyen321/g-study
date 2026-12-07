import { Pressable, View } from 'react-native';

import { studyFilters } from '@/domain/entities/review/study';
import type { StudyConfig, StudyPreview } from '@/domain/entities/review/study';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/presentation/components/segmented-control';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

const modeOptions: readonly SegmentedOption<StudyConfig['mode']>[] = [
  {
    value: 'scheduled',
    labelKey: 'review.study.scheduled',
    testID: 'review.mode.scheduled',
  },
  {
    value: 'practice',
    labelKey: 'review.study.practice',
    testID: 'review.mode.practice',
  },
];

/**
 * Flashcard setup for a new study run.
 * Keeps mode switching one tap away and offers direct free-practice entry when due cards are empty.
 */
export function StudySetup({
  config,
  preview,
  scopeTitle,
  saving,
  showOptions,
  hasRouteScope,
  onChangeConfig,
  onStart,
  onStartPractice,
  onToggleOptions,
  onOpenWordList,
  onOpenVocabulary,
  onOpenSource,
}: {
  config: StudyConfig;
  preview: StudyPreview | null;
  scopeTitle: string;
  saving: boolean;
  showOptions: boolean;
  hasRouteScope: boolean;
  onChangeConfig: (next: StudyConfig) => void;
  onStart: () => void;
  onStartPractice: () => void;
  onToggleOptions: () => void;
  onOpenWordList: () => void;
  onOpenVocabulary: () => void;
  onOpenSource: () => void;
}) {
  const available = preview?.eligible ?? 0;
  const noDue =
    config.mode === 'scheduled' &&
    preview &&
    preview.senses > 0 &&
    preview.dueOrNew === 0;
  const emptyReason =
    !preview || available > 0
      ? undefined
      : preview.senses === 0
      ? 'review.study.emptySource'
      : config.mode === 'scheduled' && preview.matching > 0
      ? 'review.study.quotaReached'
      : noDue
      ? 'review.study.noDueWithCards'
      : 'review.study.noFilterMatches';
  const canPractice =
    emptyReason === 'review.study.noDueWithCards' ||
    emptyReason === 'review.study.quotaReached';
  const resetFilter = emptyReason === 'review.study.noFilterMatches';

  return (
    <Card>
      <Block gap="md">
        <Text t18n="review.study.setup" variant="sectionTitle" />
        {!hasRouteScope && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${translate(
              'review.source.title',
            )}, ${scopeTitle}`}
            onPress={onOpenSource}
            style={({ pressed }) => [
              styles.deckRow,
              pressed && styles.deckRowPressed,
            ]}
            testID="review.deck.open"
          >
            <View style={styles.deckMeta}>
              <Text
                t18n="review.source.label"
                variant="caption"
                tone="secondary"
              />
              <Text variant="label">{scopeTitle}</Text>
            </View>
            <Icon name="chevronRight" size="xs" tone="secondary" />
          </Pressable>
        )}

        <SegmentedControl
          options={modeOptions}
          value={config.mode}
          onChange={mode =>
            onChangeConfig({
              ...config,
              mode,
              filter: mode === 'practice' ? 'all' : 'due_and_new',
            })
          }
        />

        {preview && (
          <Block gap="xs">
            <Text accessibilityLiveRegion="polite" testID="review.eligible">
              {available + ' ' + translate('review.study.eligible')}
            </Text>
            {(preview.words > 0 || preview.senses > 0) && (
              <Text tone="secondary">
                {preview.words +
                  ' ' +
                  translate('review.study.words') +
                  ' · ' +
                  preview.senses +
                  ' ' +
                  translate('review.study.senses')}
              </Text>
            )}
            {emptyReason && (
              <Text
                t18n={emptyReason}
                variant="bodySmall"
                tone="secondary"
                testID={
                  emptyReason === 'review.study.noDueWithCards'
                    ? 'review.noDueHint'
                    : 'review.setup.emptyReason'
                }
              />
            )}
          </Block>
        )}

        {canPractice ? (
          <Button
            t18n="review.study.practiceNow"
            loading={saving}
            onPress={onStartPractice}
            testID="review.startPractice"
          />
        ) : resetFilter ? (
          <Button
            t18n="review.study.resetFilter"
            onPress={() =>
              onChangeConfig({
                ...config,
                filter: config.mode === 'practice' ? 'all' : 'due_and_new',
              })
            }
            testID="review.filter.reset"
          />
        ) : preview?.senses === 0 ? (
          <Button
            t18n="review.backToVocabulary"
            variant="outline"
            onPress={onOpenVocabulary}
          />
        ) : (
          <Button
            t18n="review.study.start"
            loading={saving}
            disabled={!available}
            onPress={onStart}
            testID="review.start"
          />
        )}

        {preview && preview.entries.length > 0 && (
          <Button
            t18n="review.study.viewWords"
            variant="outline"
            onPress={onOpenWordList}
            testID="review.reader.words"
          />
        )}

        {preview && preview.missing > 0 && (
          <>
            <Text tone="secondary">
              {preview.missing + ' ' + translate('review.study.missing')}
            </Text>
            {preview.senses > 0 && (
              <Button
                t18n="review.backToVocabulary"
                variant="outline"
                onPress={onOpenVocabulary}
              />
            )}
          </>
        )}

        <Button
          t18n="review.study.options"
          variant="outline"
          selected={showOptions}
          onPress={onToggleOptions}
          testID="review.setup.options"
        />

        {showOptions && (
          <>
            <View style={styles.optionsGrid}>
              {(['targetToExplanation', 'explanationToTarget'] as const).map(
                direction => (
                  <Button
                    key={direction}
                    t18n={
                      direction === 'targetToExplanation'
                        ? 'review.study.recognition'
                        : 'review.study.production'
                    }
                    selected={config.direction === direction}
                    variant={
                      config.direction === direction ? 'secondary' : 'outline'
                    }
                    onPress={() => onChangeConfig({ ...config, direction })}
                    testID={'review.direction.' + direction}
                  />
                ),
              )}
              {(['quick', 'verified'] as const).map(reveal => (
                <Button
                  key={reveal}
                  t18n={('review.study.' + reveal) as TranslationKey}
                  selected={config.reveal === reveal}
                  variant={config.reveal === reveal ? 'secondary' : 'outline'}
                  onPress={() => onChangeConfig({ ...config, reveal })}
                  testID={'review.revealPolicy.' + reveal}
                />
              ))}
            </View>
            <Text t18n="review.study.filter" variant="label" />
            <View style={styles.optionsGrid}>
              {studyFilters
                .filter(
                  filter => config.mode === 'practice' || filter !== 'all',
                )
                .map(filter => (
                  <Button
                    key={filter}
                    t18n={('review.study.filter.' + filter) as TranslationKey}
                    selected={config.filter === filter}
                    variant={config.filter === filter ? 'secondary' : 'outline'}
                    onPress={() => onChangeConfig({ ...config, filter })}
                    testID={`review.filter.${filter}`}
                  />
                ))}
            </View>
            {config.mode === 'practice' && (
              <Button
                t18n="review.study.shuffle"
                variant={config.shuffle ? 'secondary' : 'outline'}
                selected={config.shuffle}
                onPress={() =>
                  onChangeConfig({
                    ...config,
                    shuffle: !config.shuffle,
                  })
                }
              />
            )}
            <Text t18n="review.study.limit" variant="label" />
            <View style={styles.optionsGrid}>
              {[5, 10, 20, null].map(limit => (
                <Button
                  key={limit ?? 'all'}
                  text={
                    limit === null
                      ? translate('review.study.unlimited')
                      : String(limit)
                  }
                  selected={config.limit === limit}
                  variant={config.limit === limit ? 'secondary' : 'outline'}
                  onPress={() => onChangeConfig({ ...config, limit })}
                />
              ))}
            </View>
          </>
        )}
      </Block>
    </Card>
  );
}
