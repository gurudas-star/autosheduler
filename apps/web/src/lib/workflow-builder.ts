export type BuilderNode = {
  id: string;
  key: string;
  name: string;
  type: string;
  assignedRole: string | null;
  assignedDepartmentCode: string | null;
  slaHours: number | null;
  allowClientVisibility: boolean;
  sortOrder: number;
};

export type BuilderEdge = {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  action: string;
  rework: boolean;
};

export type NodeLayout = BuilderNode & {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
};

const NODE_W = 168;
const NODE_H = 88;
const GAP_X = 48;
const ROW_Y = 56;

/** Left-to-right layout by sortOrder; rework edges curve below. */
export function layoutWorkflowNodes(nodes: BuilderNode[]): NodeLayout[] {
  const sorted = [...nodes].sort((a, b) => a.sortOrder - b.sortOrder);
  return sorted.map((n, i) => {
    const x = 24 + i * (NODE_W + GAP_X);
    const y = ROW_Y;
    return {
      ...n,
      x,
      y,
      w: NODE_W,
      h: NODE_H,
      cx: x + NODE_W / 2,
      cy: y + NODE_H / 2,
    };
  });
}

export function canvasSize(layouts: NodeLayout[]) {
  const width = Math.max(
    720,
    ...(layouts.map((n) => n.x + n.w + 48) || [720]),
  );
  const height = Math.max(280, ROW_Y + NODE_H + 120);
  return { width, height };
}

export function edgePath(
  from: NodeLayout,
  to: NodeLayout,
  rework: boolean,
): string {
  const x1 = from.x + from.w;
  const y1 = from.cy;
  const x2 = to.x;
  const y2 = to.cy;
  if (!rework && to.x >= from.x) {
    const mx = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
  }
  const dip = Math.max(from.y, to.y) + from.h + 36;
  return `M ${from.cx} ${from.y + from.h} C ${from.cx} ${dip}, ${to.cx} ${dip}, ${to.cx} ${to.y + to.h}`;
}

export function nodeTypeTone(type: string): string {
  switch (type) {
    case 'START':
    case 'END':
      return 'bg-ink/80 text-white';
    case 'TASK':
      return 'bg-tide text-white';
    case 'APPROVAL':
    case 'QA':
      return 'bg-amber-700 text-white';
    case 'CLIENT_APPROVAL':
      return 'bg-ember text-white';
    case 'PUBLISH':
      return 'bg-emerald-800 text-white';
    default:
      return 'bg-ink/60 text-white';
  }
}

export const NODE_TYPES = [
  'START',
  'TASK',
  'APPROVAL',
  'CLIENT_APPROVAL',
  'QA',
  'PUBLISH',
  'END',
  'SYSTEM',
] as const;

export const AGENCY_ROLES = [
  'owner',
  'admin',
  'manager',
  'creator',
  'account_manager',
  'content',
  'creative',
  'qa',
  'publisher',
] as const;

export const DEPARTMENT_CODES = [
  'CONTENT',
  'CREATIVE',
  'QA',
  'ACCOUNTS',
  'PUBLISHING',
] as const;

export const EDGE_ACTIONS = [
  'START',
  'SUBMIT',
  'APPROVE',
  'REJECT',
  'REQUEST_CHANGES',
  'SEND_TO_CLIENT',
  'COMPLETE_QA',
  'PUBLISH',
] as const;
