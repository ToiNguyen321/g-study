import { Text, View } from 'react-native';

import type {
  Annotation,
  ReadingFontSize,
  ReadingLineSpacing,
} from '@/domain/entities/reader/reader';
import type { VocabularyMark } from '@/domain/use-cases/vocabulary/reader-marks';

import { styles } from '../../styles';
import { annotatedLines, textRuns, visibleVocabularyGlosses } from './runs';

export function SentenceText({
  text,
  annotations,
  marks,
  fontSize,
  lineSpacing,
}: {
  text: string;
  annotations: readonly Annotation[];
  marks: readonly VocabularyMark[];
  fontSize: ReadingFontSize;
  lineSpacing: ReadingLineSpacing;
}) {
  const runs = textRuns(text, annotations, marks);
  const notes = [
    ...annotations.filter(item => item.note),
    ...visibleVocabularyGlosses(annotations, marks).flatMap(
      ({ start, end, meaning }) =>
        meaning ? [{ start, end, note: meaning }] : [],
    ),
  ];
  const readingStyle = styles.reading(fontSize, lineSpacing);
  function renderRuns(items: typeof runs) {
    return items.map(run => (
      <Text
        key={run.start}
        style={[
          run.status && styles[run.status],
          run.highlightColor && styles.highlightColor(run.highlightColor),
          run.hasNote && styles.annotationMarker,
        ]}
      >
        {run.text}
      </Text>
    ));
  }
  if (notes.length === 0) {
    return <Text style={readingStyle}>{renderRuns(runs)}</Text>;
  }

  return annotatedLines(text, notes, runs).map(line => (
    <View key={line.start} style={styles.rubyLine}>
      {line.tokens.length === 0 && <Text style={readingStyle}>{'\u00A0'}</Text>}
      {line.tokens.map(token => (
        <View key={token.start} style={styles.rubyWord}>
          <Text
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={styles.rubyNote}
            numberOfLines={1}
            testID={
              token.notes.length
                ? `reader.annotation.inline.${token.start}`
                : undefined
            }
          >
            {token.notes.length ? token.notes.join(' · ') : '\u00A0'}
          </Text>
          <Text style={readingStyle}>{renderRuns(token.runs)}</Text>
        </View>
      ))}
    </View>
  ));
}
