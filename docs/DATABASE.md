# DATABASE.md — Schema design (evolve Prisma)

**Strategy:** Extend `apps/api/prisma/schema.prisma`. Prefer additive migrations. Domain name **Client** = table `Workspace` (alias in code as Client) during transition.

---

## 1. Naming map

| PRD | Prisma / DB (proposed) |
|---|---|
| Organization | `Agency` (alias Organization in services) |
| Client | `Workspace` → domain `Client` |
| Campaign | `Campaign` (exists) — extend |
| Content item | **NEW** `ContentItem` |
| Content version | **NEW** `ContentVersion` |
| Creative task | **NEW** `CreativeAsset` or `CreativeTask` |
| Creative version | **NEW** `CreativeVersion` |
| Workflow def | **NEW** `WorkflowDefinition` |
| Workflow node | **NEW** `WorkflowNode` |
| Transition | **NEW** `WorkflowTransition` |
| Instance | **NEW** `WorkflowInstance` |
| Workflow task | **NEW** `WorkflowTask` (supersede lightweight ClientTask gradually) |
| Approval / Rejection | **NEW** `ApprovalDecision` / `RejectionRecord` |
| Comments | **NEW** `Comment` (visibility) |
| Publishing queue | **NEW** `PublishingQueueItem` (wrap/extend Post later) |
| Departments | **NEW** `Department` + `DepartmentMember` |
| SLA | **NEW** `SlaRule` |
| AI review | **NEW** `AiReview` |

Existing **Post** / **PostPlatformTarget** remain the **publishing payload** linked from approved ContentItem + CreativeVersion.

---

## 2. Core new tables (summary)

### Organization layer
- `Department` — `organizationId`, `name`, `code` (CONTENT, CREATIVE, QA, ACCOUNTS, PUBLISHING)
- `DepartmentMember` — `departmentId`, `userId`
- Expand `User.role` enum: add `account_manager`, `content`, `creative`, `qa`, `publisher` (keep owner/admin/manager/creator for back-compat then migrate)

### Client (= Workspace extensions)
Add / keep:
- contacts table `ClientContact`
- `brandGuidelinesUrl`, guidelines JSON (fonts, colors — extend brandColorsJson / brandBrainJson)
- `accountManagerUserId`
- `workflowDefinitionId` (nullable → org default)
- `status` active/archived

### Campaign (extend)
- objective, platforms[], assignedAmId, start/end (partially exists)

### Content
```text
ContentItem
  id, organizationId, clientId, campaignId?
  type (enum: social_post, reel, story, youtube, youtube_short, blog, ad, banner, carousel)
  title, topic, platform, priority, dueAt
  assignedContentUserId?
  currentVersionId?
  workflowInstanceId?
  status (denormalized cache of workflow node for query speed)
```

```text
ContentVersion
  id, contentItemId, versionNumber
  caption, description, copy, cta, hashtags
  createdById, createdAt
  changeNote
```

### Creative
```text
CreativeTask
  id, contentItemId, assignedUserId?, status, dueAt

CreativeVersion
  id, creativeTaskId, versionNumber
  fileAttachmentId (FileStorage)
  uploadedById, createdAt
  reviewStatus
```

### Workflow (engine tables)
See WORKFLOW.md — `WorkflowDefinition`, `WorkflowNode`, `WorkflowTransition`, `WorkflowInstance`, `WorkflowTask`

### Approvals / rejections
```text
ApprovalDecision
  id, instanceId, nodeId, actorUserId?, actorClientUserId?
  decision: APPROVE | REJECT | REQUEST_CHANGES
  reason, comment, visibility
  contentVersionId?, creativeVersionId?
  createdAt

RejectionRecord
  id, decisionId
  reworkTaskId
  assignedToUserId?, assignedDepartmentId?
  destinationNodeId
```

### Comments
```text
Comment
  id, organizationId, entityType, entityId
  parentId?
  authorUserId? / authorClientUserId?
  body, visibility: internal | client
  immutable; soft-delete only with audit
```

### Files
```text
FileObject
  id, organizationId, originalName, mimeType, sizeBytes
  storageKey, storageUrl
  uploadedById, entityType, entityId, versionHint
```
(Reuse/extend `MediaAsset` → migrate to FileObject or wrap)

### Tasks / SLA
```text
WorkflowTask  — primary task system
SlaRule — per node or per department durationHours
EscalationLog
```

### Publishing
```text
PublishingQueueItem
  id, agencyId, workspaceId, contentItemId
  creativeVersionId?, contentVersionId?
  platform, socialAccountId
  scheduledAt, status, error, publishedUrl
  postId?  -- link to existing Post when enqueued
```
`ContentItem.postId` links approved content to the bridge Post.
`Platform` includes `linkedin`.

### Notifications / Audit
- `Notification` — templateKey, entityType, entityId, emailStatus, payloadJson
- `NotificationTemplate` — agency-scoped `@@unique([agencyId, key])`, in-app + email channels
- `AuditLog` — `beforeJson`, `afterJson`, `ip`

### AI
```text
AiReview
  id, agencyId, workspaceId
  contentItemId?, contentVersionId?, creativeVersionId?
  provider, model, status, score, summary, issuesJson, error
```
Providers: `stub` | `vllm` (OpenAI-compatible chat completions).

---

## 3. Indexes (minimum)

- `(organizationId, clientId)` on all client-scoped tables  
- `(workflowInstanceId, status)` on tasks  
- `(assignedUserId, status, dueAt)` on WorkflowTask  
- `(contentItemId, versionNumber)` unique on versions  
- `(publishing status, scheduledAt)` on queue  

---

## 4. Migration plan

1. **Additive:** departments, workflow tables, content/creative/version, comments, queue  
2. **Backfill:** each Client gets default WorkflowDefinition (from current approvalChainJson)  
3. **Bridge:** ContentItem can create/link Post when entering publishing  
4. **Deprecate later:** free-form Post create bypassing workflow (flag + UI remove)

---

## 5. Seed data (Phase 1)

- Org “Demo Agency”
- Depts + users per role
- 2 Clients with different workflow templates (A vs C from PRD)
- Sample campaign + content item in CONTENT node

Schema DDL will land via Prisma migrate/push only after architecture approval.
