import type { LearningPack } from './contract';
export type PackRecord = {
  kind: 'lesson' | 'deck';
  id: string;
  version: number;
  raw: string;
};
export type LearningPackSource = (
  pack: LearningPack,
  signal: AbortSignal,
  progress: (bytes: number) => void,
) => Promise<{ records: AsyncIterable<PackRecord>; close(): Promise<void> }>;
