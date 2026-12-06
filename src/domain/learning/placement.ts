import { learningLevels } from './content';
import type {
  Answers,
  PlacementDefinition,
  PlacementResult,
  Question,
} from './content';

/** Reject unknown item/option IDs; unanswered items are scored zero only on submission. */
export function validateAnswers(
  questions: readonly Question[],
  answers: Answers,
): void {
  for (const [id, option] of Object.entries(answers)) {
    if (
      !questions.some(q => q.id === id && q.options.some(o => o.id === option))
    )
      throw new Error('invalidAnswer');
  }
}
/** Objective count, separate from AI/dictation metrics and SRS. */
export function scoreQuestions(
  questions: readonly Question[],
  answers: Answers,
): number {
  validateAnswers(questions, answers);
  return questions.filter(q => answers[q.id] === q.correctOptionId).length;
}
/** Highest consecutive passing band; a later pass after a gap never promotes the learner. */
export function scorePlacement(
  definition: PlacementDefinition,
  answers: Answers,
): PlacementResult {
  validateAnswers(definition.questions, answers);
  const scores = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0 };
  for (const q of definition.questions)
    if (answers[q.id] === q.correctOptionId) scores[q.band]++;
  let recommendation: PlacementResult['recommendation'] = learningLevels[0];
  let gap = false;
  let lowConfidence = false;
  for (const level of learningLevels) {
    if (scores[level] < 4) gap = true;
    else if (gap) lowConfidence = true;
    else recommendation = level;
  }
  return { scores, recommendation, lowConfidence };
}
