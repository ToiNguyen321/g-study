export const studyWidgetSchemaVersion = 1;
export const studyWidgetHorizonHours = 48;
export const studyWidgetSlotMinutes = 5;
export const studyWidgetMaxEntries = 600;
export const studyWidgetMaxBytes = 512 * 1024;
export const studyWidgetAccessoryLeaseMs = 15 * 60 * 1000;

export type StudyWidgetPrivacyState = {
  supported: boolean;
  liveActivityEnabled: boolean;
  liveActivitySupported: boolean;
  liveActivityAuthorized: boolean;
  lockContentPersisted: boolean;
  runtimeGrantActive: boolean;
  lockContentAllowed: boolean;
  needsReconfirm: boolean;
  privacyEpoch: number;
  accessoryLeaseExpiresAtMs?: number;
  appGroupAvailable: boolean;
  pendingError?: boolean;
};

export const defaultWidgetPrivacyState: StudyWidgetPrivacyState = {
  supported: false,
  liveActivityEnabled: false,
  liveActivitySupported: false,
  liveActivityAuthorized: false,
  lockContentPersisted: false,
  runtimeGrantActive: false,
  lockContentAllowed: false,
  needsReconfirm: false,
  privacyEpoch: 0,
  appGroupAvailable: false,
};

export type ReviewWidgetTimelineEntry = {
  effectiveAt: string;
  dueCount: number;
  availableToStudyCount: number;
  reviewedTodayCount: number;
  dailyReviewGoal: number;
  hasAnyEligibleCard: boolean;
  nextDueAt: string | null;
};

export type ReadingWidgetSnapshot = {
  materialId: string;
  contentVersion: number;
  segmentId: string;
  title: string;
  segmentIndex: number;
  totalSegments: number;
  textPreview: string | null;
};

export type VocabularyWidgetCandidate = {
  vocabularyId: string;
  senseId: string;
  term: string;
  phonetic: string | null;
  partOfSpeech: string | null;
  meaning: string;
  example: string | null;
};

export type VocabularyWidgetTimelineEntry = {
  effectiveAt: string;
  candidate: VocabularyWidgetCandidate | null;
};

export type StudyWidgetSnapshot = {
  schemaVersion: number;
  generationId: string;
  revision: number;
  privacyEpoch: number;
  generatedAt: string;
  validUntil: string;
  profileId: string;
  timeZone: string;
  uiLocale: string;
  lockContentAllowed: boolean;
  reviewTimeline: ReviewWidgetTimelineEntry[];
  reading: ReadingWidgetSnapshot | null;
  vocabularyTimeline: VocabularyWidgetTimelineEntry[];
};

export type QueueLiveActivityMetadata = {
  materialId: string;
  contentVersion: number;
  profileId: string;
  title: string;
  items: Array<{
    sentencePreview: string;
    translationPreview: string | null;
  }>;
};
