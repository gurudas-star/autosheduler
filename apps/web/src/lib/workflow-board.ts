/** Template A pipeline stage order for the Kanban board. */
export const PIPELINE_COLUMNS = [
  { key: 'CONTENT', label: 'Content' },
  { key: 'CONTENT_REVIEW', label: 'Content review' },
  { key: 'CREATIVE', label: 'Creative' },
  { key: 'CREATIVE_REVIEW', label: 'Creative review' },
  { key: 'ACCOUNT_MANAGER', label: 'Account manager' },
  { key: 'CLIENT_APPROVAL', label: 'Client' },
  { key: 'FINAL_QA', label: 'Final QA' },
  { key: 'PUBLISH', label: 'Publish' },
] as const;

export type PipelineColumnKey = (typeof PIPELINE_COLUMNS)[number]['key'];

const OPEN_TASK_STATUSES = new Set([
  'BACKLOG',
  'IN_PROGRESS',
  'REVIEW',
  'REWORK',
]);

export type BoardTask = {
  id: string;
  status: string;
  title: string;
  priority: string;
  dueAt: string | null;
  assignedUser: { id: string; name: string; email: string } | null;
  node: { id: string; key: string; name: string; type: string };
  instance: {
    id: string;
    status: string;
    workspaceId: string;
    contentItem: {
      id: string;
      title: string;
      statusKey: string;
      priority: string;
      workspace: { id: string; clientName: string };
    };
  };
};

export function isOpenTask(status: string): boolean {
  return OPEN_TASK_STATUSES.has(status);
}

export function isOverdue(dueAt: string | null, now = Date.now()): boolean {
  if (!dueAt) return false;
  return new Date(dueAt).getTime() < now;
}

/**
 * Normalize node keys that may appear after rework (e.g. REWORK_CONTENT → CONTENT).
 */
export function pipelineKeyForNode(nodeKey: string): string {
  if (nodeKey.startsWith('REWORK_')) {
    return nodeKey.slice('REWORK_'.length);
  }
  return nodeKey;
}

/**
 * Group open tasks by pipeline stage. Keeps one card per content item
 * (latest open task wins when duplicates exist).
 */
export function groupTasksByPipeline(
  tasks: BoardTask[],
): Record<string, BoardTask[]> {
  const columns: Record<string, BoardTask[]> = {};
  for (const col of PIPELINE_COLUMNS) {
    columns[col.key] = [];
  }
  columns.OTHER = [];

  const byContent = new Map<string, BoardTask>();
  for (const task of tasks) {
    if (!isOpenTask(task.status)) continue;
    const contentId = task.instance.contentItem.id;
    const existing = byContent.get(contentId);
    if (!existing) {
      byContent.set(contentId, task);
      continue;
    }
    // Prefer the task whose node matches the content statusKey
    const statusKey = task.instance.contentItem.statusKey;
    const existingKey = pipelineKeyForNode(existing.node.key);
    const nextKey = pipelineKeyForNode(task.node.key);
    if (
      nextKey === statusKey ||
      statusKey === `REWORK_${nextKey}` ||
      (!statusKey.includes(existingKey) && nextKey !== existingKey)
    ) {
      byContent.set(contentId, task);
    }
  }

  for (const task of byContent.values()) {
    const key = pipelineKeyForNode(task.node.key);
    if (columns[key]) {
      columns[key].push(task);
    } else {
      columns.OTHER.push(task);
    }
  }

  for (const key of Object.keys(columns)) {
    columns[key].sort((a, b) => {
      const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      return aDue - bDue;
    });
  }

  return columns;
}

export function formatPriority(priority: string): string {
  return priority.charAt(0).toUpperCase() + priority.slice(1);
}
