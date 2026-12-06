import type { ThemeMode } from './theme-mode';

/** The stored active profile is missing; recovery must be explicitly selected. */
export class InvalidActiveProfileError extends Error {
  constructor() {
    super('The active learning profile is unavailable.');
  }
}

type LocalRecord = {
  id: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  revision: number;
};

export type LocalWorkspace = {
  profile: { id: string; createdAt: string };
  languageProfile: LocalRecord & {
    targetLanguage: string;
    explanationLanguage: string;
    locale: string;
    dailyReviewGoal: number;
    preferredVoice: string | null;
  };
  settings: LocalRecord & {
    activeLanguageProfileId: string;
    aiEnabled: boolean;
    providerConfigId: string | null;
    uiLocale: string;
    themeMode: ThemeMode;
    autoSaveHighlightedVocabulary: boolean;
    onboardingCompleted: boolean;
    onboardingMaterialId: string | null;
  };
};
