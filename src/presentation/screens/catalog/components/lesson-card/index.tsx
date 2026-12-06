import { Pressable, View } from 'react-native';
import type {
  LessonDefinition,
  LessonProgress,
} from '@/domain/learning/content';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** One readable entry, with factual level/status metadata and a single accessible open action. */
export function CatalogLessonCard({
  lesson,
  progress,
  onOpen,
}: {
  lesson: LessonDefinition;
  progress?: LessonProgress;
  onOpen: (lessonId: string) => void;
}) {
  const status = progress?.unavailable
    ? 'learning.unavailable'
    : progress?.completed
    ? 'learning.completed'
    : progress
    ? 'learning.inProgress'
    : 'learning.notStarted';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${lesson.title}. ${lesson.level}. ${translate(
        status,
      )}. ${translate('learning.details')}`}
      onPress={() => onOpen(lesson.id)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      testID={`learning.lesson.${lesson.id}`}
    >
      <View style={styles.metadata}>
        <View style={styles.level}>
          <Text variant="label" tone="onSelected">
            {lesson.level}
          </Text>
        </View>
        <View style={styles.topic}>
          <Text variant="caption" tone="secondary">
            {lesson.topic}
          </Text>
        </View>
        <Icon name="chevronRight" size="sm" tone="action" />
      </View>
      <Text variant="sectionTitle">{lesson.title}</Text>
      <Text tone="secondary" variant="bodySmall" numberOfLines={2}>
        {lesson.descriptionVi}
      </Text>
      <View style={styles.footer}>
        <View style={styles.status}>
          <Icon
            name={
              progress?.completed && !progress.unavailable
                ? 'check'
                : 'bookOpen'
            }
            size="xs"
            tone={
              progress?.completed && !progress.unavailable
                ? 'success'
                : 'secondary'
            }
          />
          <Text
            t18n={status}
            variant="caption"
            tone={
              progress?.completed && !progress.unavailable
                ? 'success'
                : 'secondary'
            }
          />
        </View>
        <Text variant="caption" tone="secondary">{`${
          lesson.translations.length
        } ${translate('learning.sentenceUnit')}`}</Text>
      </View>
    </Pressable>
  );
}
