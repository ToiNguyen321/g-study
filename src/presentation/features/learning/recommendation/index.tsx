import { localApp } from '@/di/local-app';
import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { nextLesson } from '@/domain/learning/recommendation';
import type { LessonDefinition } from '@/domain/learning/content';
import { useLearning } from '@/presentation/features/learning/use-learning';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { remoteUpdatesEnabled } from '@/presentation/features/remote-updates/use-updates';

/** Small Home entry using T21 state; does not change T20 summaries, streak or SRS. */
export function LearningRecommendation() {
  const { placement, lessons } = useLearning();
  const navigation = useNavigation();
  const [lesson, setLesson] = useState<LessonDefinition | null>(null);
  const [failed, setFailed] = useState(false);
  const [unknown, setUnknown] = useState(true);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setFailed(false);
      Promise.all([
        localApp.learningCatalog(),
        placement.level(),
        lessons.progress(),
      ])
        .then(([c, l, p]) => {
          if (active) {
            setUnknown(!l);
            setLesson(nextLesson(c.lessons, p, l?.level ?? null));
          }
        })
        .catch(() => {
          if (active) {
            setLesson(null);
            setFailed(true);
          }
        });
      return () => {
        active = false;
      };
    }, [placement, lessons]),
  );
  return (
    <Card>
      <Block gap="md">
        <Text
          t18n="learning.forYou"
          variant="sectionTitle"
          accessibilityRole="header"
        />
        {lesson ? (
          <>
            <Text variant="cardTitle">{lesson.title}</Text>
            <Text variant="bodySmall" tone="secondary">
              {`${lesson.level} · ${lesson.topic}`}
            </Text>
            <Button
              t18n="learning.startLesson"
              variant="secondary"
              onPress={() =>
                navigation.navigate('LessonDetail', { lessonId: lesson.id })
              }
            />
          </>
        ) : (
          <Text
            t18n={failed ? 'learning.error' : 'learning.noNewLessons'}
            tone="secondary"
          />
        )}
        <Button
          t18n="learning.explore"
          variant="outline"
          onPress={() =>
            remoteUpdatesEnabled
              ? navigation.navigate('Tabs', {
                  screen: 'Library',
                  params: { discover: true },
                })
              : navigation.navigate('Catalog')
          }
        />
        {unknown && (
          <Button
            t18n="learning.takeTest"
            variant="outline"
            onPress={() => navigation.navigate('Placement')}
          />
        )}
        <Button
          t18n={unknown ? 'learning.levelTitle' : 'learning.changeLevel'}
          variant="outline"
          onPress={() => navigation.navigate('LearningLevel')}
        />
      </Block>
    </Card>
  );
}
