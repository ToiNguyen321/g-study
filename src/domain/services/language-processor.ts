export type TextSegment = {
  start: number;
  end: number;
  text: string;
};

export interface LanguageProcessor {
  /** Returns ranges in UTF-16 code units that reproduce the original source. */
  splitSentences(source: string): TextSegment[];
  /** Normalizes text for comparison while leaving the original source unchanged. */
  normalize(text: string): string;
}
