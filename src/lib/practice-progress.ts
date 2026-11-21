/** Browser-safe helpers for Practice Mode progress and navigation. */

type ProblemLike = { id: string; topic: string; difficulty: string };

export type TopicStatus = { solved: number; total: number; complete: boolean };

/** Per-topic progress. A topic is complete (green) once every problem in it is solved. */
export function topicStatus(
  problems: ProblemLike[],
  solvedIds: ReadonlySet<string>,
  topic: string,
): TopicStatus {
  const inTopic = problems.filter((p) => p.topic === topic);
  const solved = inTopic.filter((p) => solvedIds.has(p.id)).length;
  return { solved, total: inTopic.length, complete: inTopic.length > 0 && solved === inTopic.length };
}

/** First problem to show for a filter: the first unsolved one, otherwise the first one. */
export function pickProblem<T extends ProblemLike>(
  filtered: T[],
  solvedIds: ReadonlySet<string>,
): T | undefined {
  return filtered.find((p) => !solvedIds.has(p.id)) ?? filtered[0];
}

/** The problem after `currentId` in the filtered list, wrapping around. */
export function nextProblem<T extends ProblemLike>(filtered: T[], currentId: string | null): T | undefined {
  if (filtered.length === 0) return undefined;
  const i = filtered.findIndex((p) => p.id === currentId);
  return filtered[(i + 1) % filtered.length];
}
