import type { SampleAudioAsset, SampleAudioSource } from './sample-audio';

export const offlineModels = ['NanoInt8', 'Nano', 'Micro', 'Mini'] as const;
export const offlineVoices = [
  'Bella',
  'Jasper',
  'Luna',
  'Bruno',
  'Rosie',
  'Hugo',
  'Kiki',
  'Leo',
] as const;

export type OfflineModelId = (typeof offlineModels)[number];
export type OfflineVoiceId = (typeof offlineVoices)[number];
export type OfflineConfig = { model: OfflineModelId; voice: OfflineVoiceId };
export type OfflineSettings = {
  model: OfflineModelId | null;
  voice: OfflineVoiceId;
};
export const defaultOfflineSettings: OfflineSettings = {
  model: null,
  voice: 'Jasper',
};

export const offlineVoicePreviewText =
  'Learning English takes time. Practice a little every day.';

export type OfflineModel = {
  id: OfflineModelId;
  name: string;
  downloadBytes: number;
  modelBytes: number;
  phonemizerBytes: number;
  installed: boolean;
};
export type OfflineModelProgress = {
  bytesWritten: number;
  totalBytes?: number;
};
export type OfflineAsset = SampleAudioAsset & { cacheKey: string };
export type OfflineClip = {
  kind: 'vocabulary' | 'example' | 'preview' | 'sentence';
  ref: string;
  text: string;
};
export type OfflineJobState =
  | 'queued'
  | 'running'
  | 'paused'
  | 'cancelled'
  | 'interrupted'
  | 'failed'
  | 'completed';
export type OfflineJob = {
  id: string;
  materialId: string;
  contentVersion: number;
  config: OfflineConfig;
  state: OfflineJobState;
};
export type OfflineJobItem = {
  source: SampleAudioSource;
  cacheKey: string;
  index: number;
};
export type OfflineProgress = {
  job: OfflineJob;
  ready: number;
  total: number;
  currentIndex?: number;
};
export type OfflineLesson = {
  id: string;
  title: string;
  contentVersion: number;
  bytes: number;
  sentences: number;
};
