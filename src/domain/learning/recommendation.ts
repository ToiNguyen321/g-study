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
  return (
    ordered
      .filter(l => l.level === (level ?? 'A2') && !states.has(l.id))
      .sort(
        (a, b) =>
          Number(b.topic === topic) - Number(a.topic === topic) ||
          a.order - b.order ||
          a.id.localeCompare(b.id),
      )[0] ?? null
  );
}
