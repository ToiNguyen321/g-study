import { Pressable, View } from 'react-native';
import { translate } from '@/locales/i18n';
import { learningLevels } from '@/domain/learning/content';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { LevelOption } from './components/level-option';
import { useLearningLevel } from './hook';
import { styles } from './styles';

/** Two optional paths: an offline screening test or one-tap self-selection, sharing the same learning access. */
export function LearningLevelScreen() {
  const m = useLearningLevel();
  return (
    <>
      <Header titleKey="learning.levelTitle" onBack={m.back} />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="learning.level"
        footer={
          <View style={styles.footer}>
            {m.error && (
              <Text
                t18n="learning.error"
                tone="error"
                accessibilityRole="alert"
              />
            )}
            <Button
              text={
                m.selected
                  ? `${translate('learning.useLevel')} · ${m.selected}`
                  : translate('learning.chooseFirst')
              }
              onPress={m.save}
              disabled={!m.selected}
              loading={m.busy}
              testID="learning.level.save"
            />
            <Button
              t18n="learning.later"
              variant="outline"
              onPress={m.back}
              disabled={m.busy}
            />
          </View>
        }
      >
        <View style={styles.content}>
          <View style={styles.intro}>
            <Text
              t18n="learning.levelHeadline"
              variant="display"
              accessibilityRole="header"
            />
            <Text t18n="learning.optional" tone="secondary" />
            {m.preference && (
              <View style={styles.current}>
                <Text variant="caption" tone="secondary">{`${translate(
                  'learning.currentLevel',
                )}: ${m.preference.level} · ${translate(
                  m.preference.source === 'self'
                    ? 'learning.selfSelect'
                    : 'learning.testTitle',
                )}`}</Text>
              </View>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={translate('learning.takeTest')}
            disabled={m.busy}
            onPress={m.test}
            style={({ pressed }) => [
              styles.testCard,
              pressed && styles.pressed,
            ]}
            testID="learning.level.test"
          >
            <View style={styles.testIcon}>
              <Icon name="progress" tone="action" />
            </View>
            <View style={styles.copy}>
              <Text t18n="learning.takeTest" variant="cardTitle" />
              <Text
                t18n="learning.testShort"
                tone="secondary"
                variant="bodySmall"
              />
            </View>
            <Icon name="chevronRight" tone="muted" size="sm" />
          </Pressable>
          <Block gap="md">
            <Text
              t18n="learning.selfSelect"
              variant="sectionTitle"
              accessibilityRole="header"
            />
            <Text
              t18n="learning.levelHint"
              variant="bodySmall"
              tone="secondary"
            />
            {learningLevels.map(level => (
              <LevelOption
                key={level}
                level={level}
                selected={m.selected === level}
                disabled={m.busy}
                onSelect={() => m.select(level)}
              />
            ))}
          </Block>
        </View>
      </ScreenWrapper>
    </>
  );
}
