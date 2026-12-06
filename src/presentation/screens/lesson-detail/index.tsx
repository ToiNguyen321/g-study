import notices from '@/data/repositories/learning/content-notices.json';
import type { StaticScreenProps } from '@react-navigation/native';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useLessonDetail } from './hook';

/** Local provenance and lesson summary. Reading never requires an audio/model download. */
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
              <Text variant="sectionTitle" t18n="learning.source" />
              <Text>{l.provenance.author}</Text>
              <Text>{l.provenance.sourceUrl}</Text>
              <Text>{l.provenance.license ?? l.provenance.attribution}</Text>
              <Text>{l.provenance.attribution}</Text>
              <Text>{notices.attribution}</Text>
              <Text>{notices.cmudictLicense}</Text>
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
