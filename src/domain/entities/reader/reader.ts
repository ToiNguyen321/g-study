export const readingFontSizes = [16, 18, 20, 22] as const;
export type ReadingFontSize = (typeof readingFontSizes)[number];

export function isReadingFontSize(value: unknown): value is ReadingFontSize {
  return readingFontSizes.some(size => value === size);
}

export const readingLineSpacings = ['compact', 'standard', 'wide'] as const;
export type ReadingLineSpacing = (typeof readingLineSpacings)[number];

export function isReadingLineSpacing(
  value: unknown,
): value is ReadingLineSpacing {
  return readingLineSpacings.some(spacing => value === spacing);
}

export const highlightColors = [
  'yellow',
  'green',
  'blue',
  'pink',
  'purple',
] as const;
export type HighlightColor = (typeof highlightColors)[number];
export const defaultHighlightColor: HighlightColor = 'yellow';

export function isHighlightColor(value: unknown): value is HighlightColor {
  return highlightColors.some(color => value === color);
}

export type ReaderLocation = {
  materialId: string;
  contentVersion: number;
  segmentId: string;
};

export type ReaderSelection = {
  start: number;
  end: number;
  text: string;
};

export type ReaderSegment = { id: string; text: string };

export type Annotation = ReaderLocation &
  ReaderSelection & {
    id: string;
    revision: number;
    kind: 'highlight' | 'note';
    note: string | null;
    color: HighlightColor;
  };

export type ReaderDocument = {
  id: string;
  title: string;
  contentVersion: number;
  readingFontSize: ReadingFontSize;
  readingLineSpacing: ReadingLineSpacing;
  currentSegmentId: string | null;
  segments: ReaderSegment[];
  annotations: Annotation[];
};

export type NewAnnotation = ReaderLocation &
  ReaderSelection &
  Pick<Annotation, 'kind' | 'note'> & {
    color?: HighlightColor;
  };
