export type WorkflowActionKind =
  | 'SUBMIT'
  | 'APPROVE'
  | 'REQUEST_CHANGES'
  | 'SEND_TO_CLIENT'
  | 'COMPLETE_QA'
  | 'PUBLISH';

export type ActionDef = {
  action: WorkflowActionKind;
  label: string;
  tone: 'primary' | 'secondary' | 'danger';
  needsReason?: boolean;
  /** POST /content/:id/submit instead of /transition */
  viaContentSubmit?: boolean;
  /** POST /creative/:id/submit */
  viaCreativeSubmit?: boolean;
};

const ROLE_ALIASES: Record<string, string[]> = {
  content: ['content', 'creator', 'manager', 'admin', 'owner'],
  creative: ['creative', 'creator', 'manager', 'admin', 'owner'],
  qa: ['qa', 'manager', 'admin', 'owner'],
  account_manager: ['account_manager', 'manager', 'admin', 'owner'],
  publisher: ['publisher', 'admin', 'owner'],
  manager: ['manager', 'admin', 'owner', 'account_manager'],
  admin: ['admin', 'owner'],
  owner: ['owner'],
  creator: ['creator', 'content', 'creative', 'manager', 'admin', 'owner'],
};

/** Actions available from each workflow node (Template A / similar). */
const NODE_ACTIONS: Record<string, ActionDef[]> = {
  CONTENT: [
    {
      action: 'SUBMIT',
      label: 'Submit for review',
      tone: 'primary',
      viaContentSubmit: true,
    },
  ],
  CONTENT_REVIEW: [
    { action: 'APPROVE', label: 'Approve copy', tone: 'primary' },
    {
      action: 'REQUEST_CHANGES',
      label: 'Request changes',
      tone: 'danger',
      needsReason: true,
    },
  ],
  CREATIVE: [
    {
      action: 'SUBMIT',
      label: 'Submit creative',
      tone: 'primary',
      viaCreativeSubmit: true,
    },
  ],
  CREATIVE_REVIEW: [
    { action: 'APPROVE', label: 'Approve creative', tone: 'primary' },
    {
      action: 'REQUEST_CHANGES',
      label: 'Request changes',
      tone: 'danger',
      needsReason: true,
    },
  ],
  ACCOUNT_MANAGER: [
    { action: 'SEND_TO_CLIENT', label: 'Send to client', tone: 'primary' },
    {
      action: 'REQUEST_CHANGES',
      label: 'Send back for rework',
      tone: 'secondary',
      needsReason: true,
    },
  ],
  FINAL_QA: [
    { action: 'COMPLETE_QA', label: 'Complete QA → publish queue', tone: 'primary' },
    {
      action: 'REQUEST_CHANGES',
      label: 'Request changes',
      tone: 'danger',
      needsReason: true,
    },
  ],
  PUBLISH: [
    { action: 'PUBLISH', label: 'Mark published', tone: 'primary' },
  ],
};

export function canActOnNode(
  userRole: string,
  assignedRole: string | null | undefined,
): boolean {
  if (userRole === 'owner' || userRole === 'admin') return true;
  if (!assignedRole) return true;
  const allowed = ROLE_ALIASES[assignedRole] ?? [assignedRole];
  return allowed.includes(userRole);
}

export function getAvailableActions(
  userRole: string,
  nodeKey: string | null | undefined,
  assignedRole: string | null | undefined,
): ActionDef[] {
  if (!nodeKey) return [];
  if (nodeKey === 'CLIENT_APPROVAL') return [];
  if (!canActOnNode(userRole, assignedRole)) return [];
  return NODE_ACTIONS[nodeKey] ?? [];
}

export function formatStatusKey(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
