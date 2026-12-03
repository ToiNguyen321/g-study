import { Pressable, View } from 'react-native';

import type { ReviewDecksSummary } from '@/domain/entities/review/review';
import { studyFilters } from '@/domain/entities/review/study';
import type {
  StudyConfig,
  StudyPreview,
  StudyState,
} from '@/domain/entities/review/study';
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

import type { ReviewDeckScope } from '../../hook';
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
 * Flashcard session configuration card and inline article deck list.
 * Keeps mode switching one tap away and offers direct free-practice entry when due cards are empty.
 */
export function StudySetup({
  config,
  preview,
  decks,
  unfinished,
  loading,
  saving,
  showOptions,
  hasRouteScope,
  materialId,
  vocabularyId,
  senseId,
  onChangeConfig,
  onStart,
  onStartPractice,
  onResume,
  onConfirmEnd,
  onToggleOptions,
  onOpenWordList,
  onOpenVocabulary,
  onSelectScope,
}: {
  config: StudyConfig;
  preview: StudyPreview | null;
  decks: ReviewDecksSummary;
  unfinished: StudyState | null;
  loading: boolean;
  saving: boolean;
  showOptions: boolean;
  hasRouteScope: boolean;
  materialId?: string;
  vocabularyId?: string;
  senseId?: string;
  onChangeConfig: (next: StudyConfig) => void;
  onStart: () => void;
  onStartPractice: () => void;
  onResume: (id: string) => void;
  onConfirmEnd: (id: string) => void;
  onToggleOptions: () => void;
  onOpenWordList: () => void;
  onOpenVocabulary: () => void;
  onSelectScope: (scope: ReviewDeckScope) => void;
}) {
  const available = preview?.eligible ?? 0;
  const totalSenses = preview?.senses ?? 0;
  const noDueButHasCards =
    config.mode === 'scheduled' && available === 0 && totalSenses > 0;
  const dueSuffix = translate('review.stats.due');
  const cardSuffix = translate('review.cardCount');

  return (
    <View style={styles.root}>
      {unfinished && (
        <Card>
          <Block gap="xs">
            <Text t18n="review.study.unfinished" variant="cardTitle" />
            <Text>
              {unfinished.reviewed +
                '/' +
                unfinished.totals +
                ' ' +
                translate('review.cardCount')}
            </Text>
            {((!materialId && !vocabularyId) ||
              (materialId && unfinished.session.materialId === materialId) ||
              (vocabularyId &&
                unfinished.session.vocabularyId === vocabularyId &&
                unfinished.session.senseId === senseId)) && (
              <Button
                t18n="review.study.continue"
                onPress={() => onResume(unfinished.session.id)}
                loading={saving}
                testID="review.resume"
              />
            )}
            <Button
              t18n="review.finishEarly"
              variant="ghost"
              disabled={saving}
              onPress={() => onConfirmEnd(unfinished.session.id)}
            />
          </Block>
        </Card>
      )}

      <Card>
        <Block gap="sm">
          <View style={styles.setupHeader}>
            <Text t18n="review.study.setup" variant="sectionTitle" />
            {!hasRouteScope && (config.materialId || config.tag) && (
              <Button
                t18n="review.study.allDecks"
                variant="ghost"
                onPress={() => onSelectScope({ kind: 'all' })}
                testID="review.scope.reset"
              />
            )}
          </View>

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
              {noDueButHasCards && (
                <Text
                  t18n="review.study.noDueWithCards"
                  variant="bodySmall"
                  tone="secondary"
                  testID="review.noDueHint"
                />
              )}
              {config.mode === 'scheduled' && (
                <Text variant="caption" tone="secondary">
                  {translate('review.study.budget') + ' ' + preview.budget}
                </Text>
              )}
            </Block>
          )}

          {noDueButHasCards ? (
            <Button
              t18n="review.study.practiceNow"
              loading={saving}
              disabled={!!unfinished || loading}
              onPress={onStartPractice}
              testID="review.startPractice"
            />
          ) : (
            <Button
              t18n="review.study.start"
              loading={saving}
              disabled={!available || !!unfinished || loading}
              onPress={onStart}
              testID="review.start"
            />
          )}

          {preview && preview.entries.length > 0 && (
            <Button
              t18n="review.study.viewWords"
              variant="ghost"
              onPress={onOpenWordList}
              testID="review.reader.words"
            />
          )}

          {preview && preview.missing > 0 && (
            <>
              <Text tone="secondary">
                {preview.missing + ' ' + translate('review.study.missing')}
              </Text>
              <Button
                t18n="review.backToVocabulary"
                variant="ghost"
                onPress={onOpenVocabulary}
              />
            </>
          )}

          <Button
            t18n="review.study.options"
            variant="ghost"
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
                      variant={
                        config.filter === filter ? 'secondary' : 'outline'
                      }
                      onPress={() => onChangeConfig({ ...config, filter })}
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

          {config.mode === 'scheduled' && (
            <Text
              t18n="review.study.legacy"
              variant="caption"
              tone="secondary"
            />
          )}
        </Block>
      </Card>

      {!hasRouteScope && decks.materials.length > 0 && (
        <View style={styles.deckList}>
          <Text
            t18n="review.deck.byMaterial"
            variant="sectionTitle"
            accessibilityRole="header"
          />
          {decks.materials.map(material => {
            const selected = config.materialId === material.id;
            return (
              <Pressable
                key={material.id}
                accessibilityRole="button"
                accessibilityLabel={`${material.title}. ${material.dueCount} ${dueSuffix}, ${material.totalCount} ${cardSuffix}`}
                accessibilityState={{ selected }}
                onPress={() =>
                  onSelectScope({ kind: 'material', materialId: material.id })
                }
                style={({ pressed }) => [
                  styles.deckRow,
                  selected && styles.deckRowSelected,
                  !selected && pressed && styles.deckRowPressed,
                ]}
                testID={`review.deck.inline.${material.id}`}
              >
                <View style={styles.deckMeta}>
                  <Text
                    variant="label"
                    tone={selected ? 'onSelected' : 'primary'}
                    numberOfLines={1}
                  >
                    {material.title}
                  </Text>
                  <Text
                    variant="caption"
                    tone={selected ? 'onSelected' : 'secondary'}
                  >
                    {`${material.dueCount} ${dueSuffix} · ${material.totalCount} ${cardSuffix}`}
                  </Text>
                </View>
                <Icon
                  name="chevronRight"
                  size="xs"
                  tone={selected ? 'onSelected' : 'muted'}
                />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
