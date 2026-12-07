import type { StaticScreenProps } from '@react-navigation/native';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useLessonDetail } from './hook';

/** Shows the lesson summary and learner-facing source information. */
export function LessonDetailScreen({
  route,
}: StaticScreenProps<{ lessonId: string }>) {
  const m = useLessonDetail(route.params.lessonId);
  const l = m.lesson;
  return (
    <>
      <Header titleKey="learning.lessonTitle" onBack={m.back} />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        footer={
          l ? (
            <Button
              t18n={m.progress ? 'learning.continue' : 'learning.startLesson'}
              onPress={m.start}
              loading={m.busy}
              disabled={m.progress?.unavailable}
              testID="learning.startLesson"
            />
          ) : undefined
        }
      >
        <Block gap="lg">
          {l ? (
            <>
              <Text variant="display">{l.title}</Text>
              <Text>{`${l.level} · ${l.topic} · ${l.translations.length} câu`}</Text>
              <Text>{l.descriptionVi}</Text>
              <Text t18n="learning.lessonContents" />
              <Text t18n="learning.audioOptional" tone="secondary" />
              <Block gap="xs">
                <Text
                  variant="sectionTitle"
                  t18n="learning.source"
                  accessibilityRole="header"
                />
                <Text t18n="learning.sourceDescription" tone="secondary" />
              </Block>
              {m.progress?.unavailable && (
                <Text t18n="learning.unavailable" tone="warning" />
              )}
            </>
          ) : (
            <Text t18n="learning.preparing" />
          )}
          {m.error && (
            <Text
              t18n="learning.error"
              tone="error"
              accessibilityRole="alert"
            />
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
