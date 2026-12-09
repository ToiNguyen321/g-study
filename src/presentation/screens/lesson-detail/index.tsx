import type { StaticScreenProps } from '@react-navigation/native';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useLessonDetail } from './hook';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { DownloadJobStrip } from '@/presentation/features/learning/download-job-strip';

/** Shows the lesson summary and learner-facing source information. */
export function LessonDetailScreen({
  route,
}: StaticScreenProps<{ lessonId: string }>) {
  const m = useLessonDetail(route.params.lessonId);
  const l = m.lesson;
  const overlays = useOverlays();
  const confirmNew = () =>
    overlays.showPopup(
      ({ dismiss }) => (
        <Block gap="md">
          <Text t18n="updates.newCopy" />
          <Button t18n="common.cancel" variant="outline" onPress={dismiss} />
          <Button
            t18n="updates.open"
            onPress={() => {
              dismiss();
              m.startNew();
            }}
            testID="learning.newVersion.confirm"
          />
        </Block>
      ),
      { titleKey: 'updates.confirmOpen' },
    );
  return (
    <>
      <Header
        titleKey="learning.lessonTitle"
        onBack={m.back}
        testID="learning.detail.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        footer={
          l || m.progress ? (
            <Block gap="sm">
              <Button
                t18n={m.progress ? 'learning.continue' : 'learning.startLesson'}
                onPress={m.start}
                loading={m.busy}
                disabled={m.progress?.unavailable}
                testID="learning.startLesson"
              />
              {m.metadata && m.metadata.status !== 'downloaded' && (
                <Button
                  t18n="updates.download"
                  variant="outline"
                  onPress={m.download}
                  testID="learning.lesson.download"
                />
              )}
              {l && m.progress && l.version !== m.progress.version && (
                <Button
                  t18n="updates.confirmOpen"
                  variant="outline"
                  onPress={confirmNew}
                  testID="learning.newVersion"
                />
              )}
            </Block>
          ) : m.metadata ? (
            <Button
              t18n="updates.download"
              onPress={m.download}
              testID="learning.lesson.download"
            />
          ) : undefined
        }
      >
        <Block gap="lg">
          <DownloadJobStrip job={m.job} onManage={m.manage} />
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
            <Block gap="sm">
              <Text variant="screenTitle">{m.metadata?.title ?? ''}</Text>
              {m.metadata && (
                <Text>{`${m.metadata.level} · ${m.metadata.count}`}</Text>
              )}
              <Text t18n="downloads.notDownloaded" />
            </Block>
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
