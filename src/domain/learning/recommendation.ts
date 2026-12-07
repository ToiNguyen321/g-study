import { learningLevels } from './content';
import type {
  LearningLevel,
  LessonDefinition,
  LessonProgress,
} from './content';
/** One deterministic recommendation; unavailable/edited links never silently restore or replace user data. */
export function nextLesson(
  lessons: readonly LessonDefinition[],
  progress: readonly LessonProgress[],
  level: LearningLevel | null,
  topic?: string,
) {
  const states = new Map(progress.map(p => [p.lessonId, p]));
  const ordered = [...lessons].sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id),
  );
  const active = ordered.find(l => {
    const p = states.get(l.id);
    return p && !p.completed && !p.unavailable && !p.sourceChanged;
  });
  if (active) return active;
  const remaining = ordered.filter(l => !states.has(l.id));
  const selectedLevel = level ?? 'A2';
  // Exhausting a band suggests another available lesson without changing the learner's preference.
  return (
    remaining
      .filter(l => l.level === selectedLevel)
      .sort(
        (a, b) =>
          Number(b.topic === topic) - Number(a.topic === topic) ||
          a.order - b.order ||
          a.id.localeCompare(b.id),
      )[0] ??
    remaining.find(
      l =>
        learningLevels.indexOf(l.level) > learningLevels.indexOf(selectedLevel),
    ) ??
    remaining[0] ??
    null
  );
}
