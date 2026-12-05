export const learningGoals = [
  'communication',
  'work',
  'exam',
  'travel',
  'hobby',
  'reading',
  'other',
] as const;
export const learningLevels = [
  'unknown',
  'beginner',
  'basic',
  'intermediate',
  'advanced',
] as const;
export const studyMinutes = [5, 10, 15, 30] as const;

export type LearningGoal = (typeof learningGoals)[number];
export type LearningLevel = (typeof learningLevels)[number];
export type StudyMinutes = (typeof studyMinutes)[number];
export type LearningSetupPreferences = {
  goals: LearningGoal[];
  level: LearningLevel;
  dailyStudyMinutes: StudyMinutes | null;
};
export type LearningSetupDraft = {
  version: 1;
  profileId: string;
  step: 0 | 1 | 2 | 3;
  preferences: LearningSetupPreferences;
  primaryLanguage?: 'vi' | 'en';
  explanationExplicit?: boolean;
  uiLocale?: 'vi' | 'en';
  uiLocaleExplicit?: boolean;
};

/** Rejects unsupported versions, invalid scope and oversized onboarding state. */
export function parseLearningSetupDraft(
  raw: string,
  profileId: string,
): LearningSetupDraft | null {
  if (raw.length > 16 * 1024) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !value ||
      typeof value !== 'object' ||
      !('version' in value) ||
      value.version !== 1 ||
      !('profileId' in value) ||
      value.profileId !== profileId ||
      !('step' in value) ||
      typeof value.step !== 'number' ||
      ![0, 1, 2, 3].includes(Number(value.step)) ||
      !('preferences' in value) ||
      !value.preferences ||
      typeof value.preferences !== 'object'
    )
      return null;
    const prefs = value.preferences;
    if (
      !('goals' in prefs) ||
      !('level' in prefs) ||
      !('dailyStudyMinutes' in prefs)
    )
      return null;
    const parsed = parseLearningSetupPreferences(
      JSON.stringify(prefs.goals),
      prefs.level,
      prefs.dailyStudyMinutes,
    );
    if (!parsed) return null;
    const step = Number(value.step);
    if (step !== 0 && step !== 1 && step !== 2 && step !== 3) return null;
    const primaryLanguage =
      'primaryLanguage' in value ? value.primaryLanguage : undefined;
    const explanationExplicit =
      'explanationExplicit' in value ? value.explanationExplicit : undefined;
    const uiLocale = 'uiLocale' in value ? value.uiLocale : undefined;
    const uiLocaleExplicit =
      'uiLocaleExplicit' in value ? value.uiLocaleExplicit : undefined;
    if (
      primaryLanguage !== undefined &&
      primaryLanguage !== 'vi' &&
      primaryLanguage !== 'en'
    )
      return null;
    if (
      explanationExplicit !== undefined &&
      typeof explanationExplicit !== 'boolean'
    )
      return null;
    if (uiLocale !== undefined && uiLocale !== 'vi' && uiLocale !== 'en')
      return null;
    if (uiLocaleExplicit !== undefined && typeof uiLocaleExplicit !== 'boolean')
      return null;
    return {
      version: 1,
      profileId,
      step,
      preferences: parsed,
      ...(primaryLanguage !== undefined ? { primaryLanguage } : {}),
      ...(explanationExplicit !== undefined ? { explanationExplicit } : {}),
      ...(uiLocale !== undefined ? { uiLocale } : {}),
      ...(uiLocaleExplicit !== undefined ? { uiLocaleExplicit } : {}),
    };
  } catch {
    return null;
  }
}

/** Validates all profile drafts together, including the earlier single-draft encoding. */
export function parseLearningSetupDrafts(
  raw: string | null,
): LearningSetupDraft[] | null {
  if (raw === null) return [];
  if (raw.length > 16 * 1024) return null;
  try {
    const decoded: unknown = JSON.parse(raw);
    const entries = Array.isArray(decoded) ? decoded : [decoded];
    const drafts: LearningSetupDraft[] = [];
    const seen = new Set<string>();
    for (const entry of entries) {
      if (
        !entry ||
        typeof entry !== 'object' ||
        !('profileId' in entry) ||
        typeof entry.profileId !== 'string' ||
        seen.has(entry.profileId)
      )
        return null;
      const draft = parseLearningSetupDraft(
        JSON.stringify(entry),
        entry.profileId,
      );
      if (!draft) return null;
      seen.add(draft.profileId);
      drafts.push(draft);
    }
    return drafts;
  } catch {
    return null;
  }
}

/** Validates persisted and imported preferences; malformed external values are rejected. */
export function parseLearningSetupPreferences(
  goals: unknown,
  level: unknown,
  minutes: unknown,
): LearningSetupPreferences | null {
  if (typeof goals !== 'string' || typeof level !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(goals);
    if (
      !Array.isArray(parsed) ||
      parsed.some(
        value =>
          typeof value !== 'string' ||
          !learningGoals.some(goal => goal === value),
      ) ||
      new Set(parsed).size !== parsed.length
    )
      return null;
    const matchedLevel = learningLevels.find(value => value === level);
    const matchedMinutes =
      minutes === null ? null : studyMinutes.find(value => value === minutes);
    if (!matchedLevel || matchedMinutes === undefined) return null;
    return {
      goals: parsed.map(value => learningGoals.find(goal => goal === value)!),
      level: matchedLevel,
      dailyStudyMinutes: matchedMinutes,
    };
  } catch {
    return null;
  }
}
