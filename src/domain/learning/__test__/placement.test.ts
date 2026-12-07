import starter from '../../../../resources/learning-content/packs/starter-draft.json';
import full from '../../../../resources/learning-content/packs/full-draft.json';
import { mapBundledLearningContent } from '@/data/repositories/learning/map-bundled-content';
import { scorePlacement } from '../placement';
import { learningLevels } from '../content';
import type { Answers } from '../content';
import {
  createAssessmentSession,
  formatAssessmentTime,
} from '../assessment-session';
import { nextLesson } from '../recommendation';
const { catalog, placement } = mapBundledLearningContent(starter, full);
function answers(counts: number[]) {
  const result: Answers = {};
  learningLevels.forEach((band, i) => {
    placement.questions
      .filter(q => q.band === band)
      .slice(0, counts[i])
      .forEach(q => {
        result[q.id] = q.correctOptionId;
      });
  });
  return result;
}
test.each([
  [5, 4, 4, 2, 1, 'B1', false],
  [5, 2, 5, 4, 2, 'A1', true],
  [0, 0, 0, 0, 0, 'A1', false],
  [5, 5, 5, 5, 5, 'C1', false],
])('consecutive-band score %s,%s,%s,%s,%s', (...values) => {
  const counts = values.slice(0, 5) as number[];
  const result = scorePlacement(placement, answers(counts));
  expect(result.recommendation).toBe(values[5]);
  expect(result.lowConfidence).toBe(values[6]);
});
test('rejects unknown keys/options and ignores display order', () => {
  expect(() => scorePlacement(placement, { unknown: 'x' })).toThrow();
  expect(() =>
    scorePlacement(placement, { [placement.questions[0].id]: 'wrong-key' }),
  ).toThrow();
  const shuffled = {
    ...placement,
    questions: placement.questions.map(q => ({
      ...q,
      options: [...q.options].reverse(),
    })),
  };
  expect(
    scorePlacement(shuffled, answers([5, 5, 5, 5, 5])).recommendation,
  ).toBe('C1');
});
test('timer is monotonic, stops on invalidation and cannot submit afterwards', () => {
  let tick = 10;
  const session = createAssessmentSession(() => tick);
  tick = 65_010;
  expect(formatAssessmentTime(session.elapsedMs())).toBe('01:05');
  session.invalidate();
  tick = 130_000;
  expect(session.elapsedMs()).toBe(65_000);
  expect(() => session.assertActive()).toThrow('assessmentInvalidated');
  expect(() => session.complete()).toThrow();
});
test('successful submission freezes time and background does not revoke an already complete session', () => {
  let time = 0;
  const s = createAssessmentSession(() => time);
  time = 1234;
  s.complete();
  s.invalidate();
  time = 8000;
  expect(s.elapsedMs()).toBe(1234);
  expect(s.isInvalidated()).toBe(false);
});
test('recommendations respect selected level, continue active work and never auto-restore removed lessons', () => {
  const first = nextLesson(catalog.lessons, [], null)!;
  expect(first.level).toBe('A2');
  const p = {
    lessonId: first.id,
    version: first.version,
    materialId: 'm',
    completed: false,
    unavailable: false,
    sourceChanged: false,
  };
  expect(nextLesson(catalog.lessons, [p], 'B2')?.id).toBe(first.id);
  expect(
    nextLesson(catalog.lessons, [{ ...p, unavailable: true }], 'B2')?.level,
  ).toBe('B2');
});

test('exhausting a level suggests unstarted higher content without reviving unavailable copies', () => {
  const done = catalog.lessons
    .filter(l => l.level === 'A2')
    .map(l => ({
      lessonId: l.id,
      version: l.version,
      materialId: l.id,
      completed: true,
      unavailable: false,
      sourceChanged: false,
    }));
  expect(nextLesson(catalog.lessons, done, 'A2')?.level).toBe('B1');
  const unavailable = catalog.lessons.map(l => ({
    lessonId: l.id,
    version: l.version,
    materialId: l.id,
    completed: false,
    unavailable: true,
    sourceChanged: false,
  }));
  expect(nextLesson(catalog.lessons, unavailable, 'A2')).toBeNull();
});
