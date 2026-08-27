/** Open WorkflowTask statuses that can still breach SLA. */
export const OPEN_TASK_STATUSES = [
  'BACKLOG',
  'IN_PROGRESS',
  'REVIEW',
  'REWORK',
] as const;

export type OpenTaskStatus = (typeof OPEN_TASK_STATUSES)[number];

export const DEFAULT_ESCALATE_AFTER_HOURS = 2;

/**
 * Decide which escalation level(s) apply for an overdue open task.
 * Level 1: dueAt < now
 * Level 2: dueAt + escalateAfterHours < now
 */
export function resolveEscalationLevels(
  dueAt: Date | null | undefined,
  now: Date,
  escalateAfterHours = DEFAULT_ESCALATE_AFTER_HOURS,
): number[] {
  if (!dueAt) return [];
  const due = dueAt.getTime();
  const t = now.getTime();
  if (due >= t) return [];
  const levels = [1];
  const level2At = due + escalateAfterHours * 3600_000;
  if (level2At < t) levels.push(2);
  return levels;
}

export function isOpenTaskStatus(status: string): boolean {
  return (OPEN_TASK_STATUSES as readonly string[]).includes(status);
}
