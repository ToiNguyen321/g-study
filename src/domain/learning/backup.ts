import { isLearningLevel } from './content';
import { scorePlacement, scoreQuestions, validateAnswers } from './placement';
import { validateCatalog, validatePlacement } from './validator';
import type { Answers, Question } from './content';

function json(value: unknown): unknown {
  if (typeof value !== 'string' || value.length > 1024 * 1024)
    throw new Error('invalidSnapshot');
  return JSON.parse(value);
}
function answers(value: unknown): Answers {
  const v = json(value);
  if (
    !v ||
    typeof v !== 'object' ||
    Array.isArray(v) ||
    Object.values(v).some(o => typeof o !== 'string')
  )
    throw new Error('invalidAnswers');
  return v as Answers;
}
function date(v: unknown) {
  return typeof v === 'string' && Number.isFinite(Date.parse(v));
}
/** Validates ownership/profile/material scope and immutable content snapshots before any restore mutation. */
export function validLearningBackup(
  data: Record<string, Record<string, unknown>[]>,
): boolean {
  try {
    const deckIds = new Map(data.vocabularyDecks.map(d => [d.id, d]));
    const seenDecks = new Set<string>();
    for (const link of data.catalogDeckLinks) {
      const deck = deckIds.get(link.deck_id);
      const key = JSON.stringify([
        link.language_profile_id,
        link.catalog_deck_id,
      ]);
      if (
        !deck ||
        deck.language_profile_id !== link.language_profile_id ||
        typeof link.catalog_deck_id !== 'string' ||
        seenDecks.has(key)
      )
        return false;
      seenDecks.add(key);
    }
    const profile = new Set(data.languageProfiles.map(p => p.id));
    const material = new Map(data.materials.map(m => [m.id, m]));
    const attempts = new Map(data.placementAttempts.map(a => [a.id, a]));
    for (const key of [
      'learningLevels',
      'placementAttempts',
      'catalogMaterialLinks',
      'catalogQuizAttempts',
    ]) {
      if (data[key].length > 10000) return false;
      const ids = new Set<unknown>();
      for (const r of data[key]) {
        if (!profile.has(r.language_profile_id)) return false;
        const identity =
          key === 'learningLevels'
            ? r.language_profile_id
            : key === 'catalogMaterialLinks'
            ? JSON.stringify([r.language_profile_id, r.lesson_id, r.version])
            : r.id;
        if (!identity || ids.has(identity)) return false;
        ids.add(identity);
        if (key === 'learningLevels') {
          if (
            !isLearningLevel(r.level) ||
            !['self', 'placement'].includes(String(r.source)) ||
            !date(r.updated_at)
          )
            return false;
          if (r.source === 'placement') {
            const a = attempts.get(r.attempt_id);
            if (
              !a ||
              a.language_profile_id !== r.language_profile_id ||
              !a.submitted_at ||
              a.invalidated_at !== null
            )
              return false;
            const definition = json(a.definition);
            validatePlacement(definition, false);
            if (
              scorePlacement(definition, answers(a.answers)).recommendation !==
              r.level
            )
              return false;
          } else if (r.attempt_id !== null) return false;
        } else if (key === 'placementAttempts') {
          if (
            typeof r.id !== 'string' ||
            !date(r.started_at) ||
            (r.invalidated_at !== null && !date(r.invalidated_at)) ||
            (r.elapsed_ms !== null &&
              (!Number.isSafeInteger(r.elapsed_ms) || Number(r.elapsed_ms) < 0))
          )
            return false;
          const definition = json(r.definition);
          validatePlacement(definition, false);
          const a = answers(r.answers);
          validateAnswers(definition.questions, a);
          if (r.submitted_at === null) {
            if (r.result !== null) return false;
          } else if (
            !date(r.submitted_at) ||
            JSON.stringify(json(r.result)) !==
              JSON.stringify(scorePlacement(definition, a))
          )
            return false;
        } else {
          const m = material.get(r.material_id);
          if (
            !m ||
            m.language_profile_id !== r.language_profile_id ||
            typeof r.lesson_id !== 'string' ||
            typeof r.version !== 'string'
          )
            return false;
          if (key === 'catalogMaterialLinks') {
            const catalog: unknown = {
              schemaVersion: 1,
              catalogVersion: 'backup',
              lessons: [json(r.snapshot)],
              decks: [],
            };
            validateCatalog(catalog, false);
            if (
              catalog.lessons[0].id !== r.lesson_id ||
              catalog.lessons[0].version !== r.version ||
              (r.completed_at !== null && !date(r.completed_at))
            )
              return false;
          } else {
            // Validate quiz shape via its corresponding original lesson snapshot; no catalog/network dependency.
            const link = data.catalogMaterialLinks.find(
              l =>
                l.material_id === r.material_id &&
                l.language_profile_id === r.language_profile_id &&
                l.lesson_id === r.lesson_id &&
                l.version === r.version,
            );
            if (
              !link ||
              !date(r.submitted_at) ||
              !Number.isSafeInteger(r.elapsed_ms) ||
              Number(r.elapsed_ms) < 0 ||
              (r.invalidated_at !== null && !date(r.invalidated_at))
            )
              return false;
            const l = json(link.snapshot) as { quiz: Question[] };
            if (
              JSON.stringify(json(r.snapshot)) !== JSON.stringify(l.quiz) ||
              r.score !== scoreQuestions(l.quiz, answers(r.answers))
            )
              return false;
          }
        }
      }
    }
    const drafts = data.placementAttempts
      .filter(a => a.submitted_at === null && a.invalidated_at === null)
      .map(a => a.language_profile_id);
    return new Set(drafts).size === drafts.length;
  } catch {
    return false;
  }
}
