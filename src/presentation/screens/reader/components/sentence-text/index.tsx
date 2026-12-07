import { useState } from 'react';
import { Text, View } from 'react-native';

import type { LayoutRectangle, TextStyle } from 'react-native';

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
  if (notes.length === 0) {
    return <Text style={readingStyle}>{renderRuns(runs)}</Text>;
  }

  return annotatedLines(text, notes, runs).map(line => (
    <GlossLine key={line.start} line={line} readingStyle={readingStyle} />
  ));
}

type Line = ReturnType<typeof annotatedLines>[number];
type Anchor = Pick<LayoutRectangle, 'x' | 'y'>;

function renderRuns(runs: ReturnType<typeof textRuns>) {
  return runs.map(run => (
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

/** Word text determines wrapping. Glosses use the measured start of each word
 * and may extend over unannotated neighbors on the same visual line.
 */
function GlossLine({
  line,
  readingStyle,
}: {
  line: Line;
  readingStyle: TextStyle;
}) {
  const [width, setWidth] = useState(0);
  const [anchors, setAnchors] = useState<Record<number, Anchor>>({});
  const glosses = line.tokens.filter(token => token.notes.length > 0);

  function positionGloss(start: number, { x, y }: Anchor) {
    setAnchors(previous =>
      previous[start]?.x === x && previous[start]?.y === y
        ? previous
        : { ...previous, [start]: { x, y } },
    );
  }

  return (
    <View
      style={styles.rubyLine}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      testID={`reader.annotation.line.${line.start}`}
    >
      {line.tokens.length === 0 && <Text style={readingStyle}>{'\u00A0'}</Text>}
      {line.tokens.map(token => (
        <View
          key={token.start}
          style={styles.rubyWord}
          onLayout={
            token.notes.length
              ? event => positionGloss(token.start, event.nativeEvent.layout)
              : undefined
          }
          testID={`reader.annotation.anchor.${token.start}`}
        >
          <Text
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={styles.rubyNote}
          >
            {'\u200B'}
          </Text>
          <Text style={readingStyle}>{renderRuns(token.runs)}</Text>
        </View>
      ))}
      {glosses.map((token, index) => {
        const anchor = anchors[token.start];
        const next = anchors[glosses[index + 1]?.start];
        const right =
          anchor && next && next.y === anchor.y && next.x > anchor.x
            ? next.x
            : width;
        return (
          <Text
            key={token.start}
            accessibilityElementsHidden
            importantForAccessibility="no"
            pointerEvents="none"
            style={[
              styles.rubyNote,
              styles.rubyOverlay(
                anchor?.x ?? 0,
                anchor?.y ?? 0,
                anchor ? Math.max(0, right - anchor.x) : 0,
              ),
            ]}
            numberOfLines={1}
            testID={`reader.annotation.inline.${token.start}`}
          >
            {token.notes.join(' · ')}
          </Text>
        );
      })}
    </View>
  );
}
