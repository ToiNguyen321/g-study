import type { ThemeMode } from './theme-mode';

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
  };
};
