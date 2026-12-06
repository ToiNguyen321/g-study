import { isValidImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import { isLearningLevel, learningLevels } from './content';
import type { ContentCatalog, PlacementDefinition } from './content';

function record(v: unknown): asserts v is Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v))
    throw new Error('invalidObject');
}
function text(v: unknown, max = 2000): asserts v is string {
  if (
    typeof v !== 'string' ||
    !v.trim() ||
    v.length > max ||
    /[<>\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(v)
  )
    throw new Error('invalidText');
}
function identity(v: unknown) {
  text(v, 100);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(v)) throw new Error('invalidId');
}
function unique(items: unknown[], key: string) {
  const ids = new Set<unknown>();
  for (const item of items) {
    record(item);
    identity(item[key]);
    if (ids.has(item[key])) throw new Error('duplicateId');
    ids.add(item[key]);
  }
}
function provenance(v: unknown, approved: boolean) {
  record(v);
  for (const key of ['author', 'sourceUrl', 'accessedAt', 'attribution'])
    text(v[key]);
  if (
    !/^https:\/\//.test(String(v.sourceUrl)) ||
    !Number.isFinite(Date.parse(String(v.accessedAt)))
  )
    throw new Error('invalidSource');
  if (v.license !== null) text(v.license);
  if (
    v.review !== 'draft' &&
    v.review !== 'approved' &&
    v.review !== 'ai-reviewed'
  )
    throw new Error('invalidReview');
  if (approved && v.review !== 'approved' && v.review !== 'ai-reviewed')
    throw new Error('unreviewedContent');
  if (v.review === 'approved' || v.review === 'ai-reviewed') {
    text(v.reviewer);
    text(v.reviewedAt);
    if (!Number.isFinite(Date.parse(String(v.reviewedAt))))
      throw new Error('invalidReviewDate');
  }
}
function questions(v: unknown, count: number) {
  if (!Array.isArray(v) || v.length !== count)
    throw new Error('invalidQuestionCount');
  unique(v, 'id');
  for (const q of v) {
    record(q);
    if (
      !isLearningLevel(q.band) ||
      !['vocabulary', 'grammar', 'reading'].includes(String(q.skill))
    )
      throw new Error('invalidBand');
    text(q.prompt);
    text(q.rationaleVi);
    if (!Array.isArray(q.options) || q.options.length !== 4)
      throw new Error('invalidOptions');
    unique(q.options, 'id');
    const labels = new Set<string>();
    for (const o of q.options) {
      record(o);
      text(o.text);
      labels.add(o.text.trim().toLowerCase());
    }
    if (
      labels.size !== 4 ||
      q.options.filter(o => o.id === q.correctOptionId).length !== 1
    )
      throw new Error('invalidAnswerKey');
  }
}
/** External JSON boundary, also used by the offline builder. Draft mode is explicitly QA only. */
export function validateCatalog(
  v: unknown,
  approved = true,
): asserts v is ContentCatalog {
  record(v);
  identity(v.catalogVersion);
  if (JSON.stringify(v).length > 15 * 1024 * 1024)
    throw new Error('catalogTooLarge');
  if (
    v.schemaVersion !== 1 ||
    !Array.isArray(v.lessons) ||
    !Array.isArray(v.decks) ||
    v.lessons.length > 100 ||
    v.decks.length > 50
  )
    throw new Error('invalidCatalog');
  unique(v.lessons, 'id');
  unique(v.decks, 'id');
  for (const l of v.lessons) {
    record(l);
    identity(l.version);
    text(l.title, 120);
    text(l.descriptionVi);
    text(l.sourceText, 30000);
    text(l.topic, 100);
    if (
      !isLearningLevel(l.level) ||
      !Number.isSafeInteger(l.order) ||
      Number(l.order) < 0
    )
      throw new Error('invalidLesson');
    provenance(l.provenance, approved);
    questions(l.quiz, 3);
    if (
      !Array.isArray(l.words) ||
      l.words.length < 5 ||
      l.words.length > 10 ||
      !l.words.every(isValidImportItem)
    )
      throw new Error('invalidWords');
    if (
      !Array.isArray(l.translations) ||
      l.translations.length === 0 ||
      l.translations.length > 1000
    )
      throw new Error('invalidTranslations');
    let previousEnd = 0;
    for (const t of l.translations) {
      record(t);
      text(t.translationVi);
      text(t.source);
      if (
        !Number.isSafeInteger(t.start) ||
        !Number.isSafeInteger(t.end) ||
        Number(t.start) < previousEnd ||
        Number(t.end) <= Number(t.start) ||
        l.sourceText.slice(Number(t.start), Number(t.end)) !== t.source ||
        l.sourceText.slice(previousEnd, Number(t.start)).trim()
      )
        throw new Error('invalidOffset');
      previousEnd = Number(t.end);
    }
    if (l.sourceText.slice(previousEnd).trim())
      throw new Error('missingTranslation');
  }
  for (const d of v.decks) {
    record(d);
    identity(d.version);
    text(d.title, 120);
    text(d.topic, 100);
    if (
      !isLearningLevel(d.level) ||
      !Array.isArray(d.entries) ||
      d.entries.length !== 20 ||
      !d.entries.every(isValidImportItem) ||
      d.entries.some(e => !e.meaning.trim())
    )
      throw new Error('invalidDeck');
    provenance(d.provenance, approved);
  }
}
/** Enforces the 2 vocabulary / 1 grammar / 2 reading blueprint for every band. */
export function validatePlacement(
  v: unknown,
  approved = true,
): asserts v is PlacementDefinition {
  record(v);
  identity(v.version);
  provenance(v.provenance, approved);
  questions(v.questions, 25);
  if (!Array.isArray(v.questions)) throw new Error('invalidQuestions');
  for (const band of learningLevels) {
    for (const [skill, count] of [
      ['vocabulary', 2],
      ['grammar', 1],
      ['reading', 2],
    ] as const) {
      if (
        v.questions.filter(q => q.band === band && q.skill === skill).length !==
        count
      )
        throw new Error('invalidBlueprint');
    }
  }
}
