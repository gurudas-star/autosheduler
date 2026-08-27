# WORKFLOW.md — Configurable Workflow Engine

**Principle:** No scattered business status assignments. All lifecycle moves go through `WorkflowEngine`.

---

## 1. Concepts

| Concept | Meaning |
|---|---|
| **Definition** | Template graph (per org; assigned to Client) |
| **Node** | A step (CONTENT, CONTENT_REVIEW, CREATIVE, …) |
| **Transition** | Edge: fromNode + action + conditions → toNode |
| **Instance** | Running case for one ContentItem |
| **Task** | Human work unit created when instance enters a node |
| **Action** | SUBMIT, APPROVE, REJECT, REQUEST_CHANGES, ASSIGN, COMPLETE_QA, SEND_TO_CLIENT, … |

---

## 2. Data model

```text
WorkflowDefinition
  id, organizationId, name, version, isActive

WorkflowNode
  id, definitionId, key, name
  type: START | TASK | APPROVAL | CLIENT_APPROVAL | QA | PUBLISH | END | SYSTEM
  assignedRole?, assignedDepartmentCode?
  slaHours?
  allowClientVisibility: boolean
  configJson  -- forms, required versions, etc.

WorkflowTransition
  id, definitionId
  fromNodeId, toNodeId
  action           -- APPROVE, REJECT, SUBMIT, REQUEST_CHANGES, ...
  conditionJson?   -- optional
  rework: boolean  -- if true, creates rework task + preserves versions
  notifyRoles[] / notifyDepartments[]

WorkflowInstance
  id, organizationId, clientId, contentItemId
  definitionId
  currentNodeId
  status: RUNNING | COMPLETED | CANCELLED
  startedAt, completedAt?

WorkflowTask
  id, instanceId, nodeId
  title, assignedUserId?, departmentId?
  status: BACKLOG | IN_PROGRESS | REVIEW | REJECTED | REWORK | APPROVED | COMPLETED
  priority, dueAt
  relatedCreativeTaskId?
  createdAt, completedAt?
```

---

## 3. Seed templates (PRD examples)

### Template A — Standard
```text
START → CONTENT → CONTENT_REVIEW → CREATIVE → CREATIVE_REVIEW
  → ACCOUNT_MANAGER → CLIENT_APPROVAL → FINAL_QA → PUBLISH → END
```

Reject from CLIENT_APPROVAL → CREATIVE (rework) or CONTENT (if copy issue — AM chooses or tagged reason type).

### Template B — Legal
```text
… → CREATIVE → LEGAL → ACCOUNT_MANAGER → CLIENT → QA → PUBLISH
```

### Template C — Lightweight
```text
CONTENT → CREATIVE → ACCOUNT_MANAGER → CLIENT → PUBLISH
```

---

## 4. Engine API (internal)

```ts
interface WorkflowEngine {
  start(contentItemId, definitionId): Promise<WorkflowInstance>;
  transition(input: {
    instanceId: string;
    action: string;
    actor: { userId?: string; clientUserId?: string; role: string };
    comment?: string;
    visibility?: 'internal' | 'client';
    reason?: string;           // required on REJECT / REQUEST_CHANGES
    meta?: Record<string, unknown>;
  }): Promise<{ instance; task?; decision? }>;
  getTimeline(instanceId): Promise<TimelineStep[]>;
}
```

### On `transition`

1. Load instance + current node + allowed transitions for `action`
2. Authorize actor (role / dept / client)
3. Validate conditions (e.g. creative version exists)
4. Write `ApprovalDecision` if approval-type node
5. If REJECT / REQUEST_CHANGES:
   - require reason
   - create `RejectionRecord`
   - create REWORK `WorkflowTask` at destination node
   - do **not** delete versions
6. Move `currentNodeId`
7. Complete previous task; open new task(s)
8. Apply SLA dueAt from node.slaHours
9. Emit notification events
10. AuditLog before/after
11. If enter PUBLISH node → `PublishingQueueService.enqueue(...)`

---

## 5. Rejection & rework (critical)

Never only `status = rejected`.

```text
Actor REQUEST_CHANGES / REJECT
  → ApprovalDecision + RejectionRecord
  → Transition to rework destination node
  → New WorkflowTask (REWORK)
  → Notify assignee + Account Manager
  → Version stay; next submit creates Version N+1
```

Unlimited cycles: V1 → reject → V2 → reject → V3 → approve.

---

## 6. Timeline UX (required)

For every content item:

```text
✓ Content Created
✓ Content Approved
● Waiting for Client
○ Final QA
○ Publishing
○ Published
```

Source: instance history + decisions (not hard-coded UI flags).

---

## 7. SLA & escalation

- BullMQ queue `sla-escalate` every **5 minutes** (`apps/worker`)
- Finds open `WorkflowTask` (`BACKLOG` / `IN_PROGRESS` / `REVIEW` / `REWORK`) with `dueAt < now`
- **L1**: notify assignee (or first user with node `assignedRole`)
- **L2**: after `SlaRule.escalateAfterHours` (default 2h past due) → workspace AM, else owner/admin
- Unique `EscalationLog(taskId, level)` prevents re-spam
- Optional overrides via `SlaRule`; fallback duration still from `WorkflowNode.slaHours` on task open
- API: `GET /workflow-tasks?overdue=true`, `POST /workflow-tasks/sla/run` (owner/admin)

---

## 8. Visual builder

Owner/admin UI at `/workflows` + `/workflows/[id]`:

- Canvas of nodes (type, role, SLA) and labeled transitions
- CRUD via `POST/PATCH/DELETE /workflows/:id/nodes|transitions`
- Clone when definition has **running** instances (graph locked)
- Bind client: `PATCH /workflows/clients/:clientId/bind`

Builder only writes Definition / Node / Transition — engine unchanged.
---

## 9. Migration from current approvalChainJson

```text
["creator","manager","client"]
  → seed nodes CONTENT_REVIEW-ish internal + CLIENT_APPROVAL
  → attach WorkflowDefinition to each Client
```

Existing pending ApprovalRequest rows: freeze; new content uses engine.
