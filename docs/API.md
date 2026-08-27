# API.md — REST surface (target)

Base: `https://api…` (local `:4000`)  
Auth: `Authorization: Bearer <agency|client JWT>`  
Validation: Zod via `@agencyflow/shared`  
Pagination: `?page=&limit=` on lists  

---

## Existing (keep / rename in docs)

| Area | Prefix |
|---|---|
| Auth | `/auth/*` |
| Agencies / org | `/agencies/*` |
| Clients (workspaces) | `/workspaces/*` + `/crm/*` |
| Campaigns | `/campaigns/*` |
| Posts / publish | `/posts/*` |
| Approvals (legacy) | `/approvals/*` |
| Client portal | `/client/*`, `/client-auth/*` |
| Media | `/media/*` |
| AI captions | `/ai/*` |
| Notifications | `/notifications/*` |
| Analytics / reports | `/analytics/*`, `/reports/*` |

---

## New modules (phased)

### Auth enhancements
```text
POST /auth/forgot-password
POST /auth/reset-password
PATCH /auth/me/password
```

### Users & departments
```text
GET/POST    /users
PATCH       /users/:id
GET/POST    /departments
POST        /departments/:id/members
```

### Clients (alias of workspace)
```text
GET/POST    /clients
GET/PATCH   /clients/:id
GET/POST    /clients/:id/contacts
PATCH       /clients/:id/brand-guidelines
PATCH       /clients/:id/workflow   -- bind WorkflowDefinition
```

### Campaigns (extend)
```text
CRUD already; add filters platform, status, AM
```

### Content
```text
GET/POST    /content
GET/PATCH   /content/:id
POST        /content/:id/versions
GET         /content/:id/versions
POST        /content/:id/submit      -- workflow action
GET         /content/:id/timeline
```

### Creative
```text
GET/POST    /creative
POST        /creative/:id/versions   -- multipart / upload URL
GET         /creative/:id/versions
POST        /creative/:id/submit
```

### Workflow
```text
GET/POST    /workflows
POST        /workflows/ensure-templates
GET/PATCH   /workflows/:id
POST        /workflows/:id/clone
POST        /workflows/:id/nodes
PATCH/DELETE /workflows/:id/nodes/:nodeId
POST        /workflows/:id/transitions
PATCH/DELETE /workflows/:id/transitions/:transitionId
PATCH       /workflows/clients/:clientId/bind
POST        /workflows/instances/:id/transition
GET         /workflows/instances/:id
GET         /workflows/instances/:id/timeline
```

Graph edits are blocked while the definition has **RUNNING** instances — clone first.
### Tasks
```text
GET         /tasks                 -- filters: assignee, dept, status, client
PATCH       /tasks/:id
GET         /tasks/board           -- kanban columns
```

### Approvals / reviews
```text
POST        /reviews/:taskId/decide   -- APPROVE | REJECT | REQUEST_CHANGES
GET         /reviews/history/:contentId
```

### Comments
```text
GET/POST    /comments?entityType=&entityId=
  body: { body, visibility, parentId? }
```

### Notifications
```text
GET         /notifications
PATCH       /notifications/read-all
PATCH       /notifications/:id/read
GET         /notifications/templates          (owner|admin)
POST        /notifications/templates          (owner|admin)
POST        /notifications/templates/ensure-defaults  (owner|admin)
```

Templates interpolate `{{vars}}`. Email uses `EMAIL_PROVIDER=stub` (console) via worker queue `notify-email`.

Default keys: `workflow.transition`, `workflow.rework`, `workflow.client_decision`, `comment.mention`, `content.assigned`.

### Publishing
```text
GET         /publishing/queue?workspaceId=&status=
POST        /publishing/queue
  body: { contentItemId, socialAccountIds?, scheduledAt?, contentFormat? }
POST        /publishing/queue/:id/retry
PATCH       /publishing/queue/:id/schedule
  body: { scheduledAt }
```

Entering a workflow `PUBLISH` node auto-enqueues (creates Post from content/creative versions). LinkedIn uses stub publisher.

### Calendar
```text
GET         /calendar?from=&to=&clientId=&platform=&status=
GET         /posts/calendar?from=&to=&workspaceId=&platform=&status=&workflowStatus=
```

### Dashboards
```text
GET         /dashboards/me     -- role-aware counts + queues
GET         /agencies/action-center  -- existing ops strip
GET         /client/dashboard        -- client portal (Phase 4)
```

### Search
```text
GET         /search?q=&limit=
GET         /content?workspaceId=&statusKey=&platform=&priority=&assignedToMe=&q=
```

### Reports
```text
GET         /reports/productivity?days=30
GET         /reports/approvals?days=30
GET         /reports/publishing?days=30
GET         /reports/team?days=30
GET         /reports/workspace/:workspaceId
POST        /reports/workspace/:workspaceId/monthly
GET         /reports/:id
```

### Audit
```text
GET         /audit?entity=&entityId=
```

### AI QA
```text
POST        /ai/qa/run
  body: { contentItemId?, contentVersionId?, creativeVersionId? }
GET         /ai/qa?contentItemId=
GET         /ai/qa/:id
```

Providers: `AI_QA_PROVIDER=auto|stub|vllm`. Cloud default `https://cloudapi.123ivr.in/vllm` + model `sarvam-m`.

### Client portal (restricted DTOs)
```text
GET  /client/dashboard
GET  /client/approvals
GET  /client/content/:id     -- no internal comments
POST /client/approvals/:id/decide
```

---

## Error format

```json
{ "statusCode": 400, "message": "...", "errors": [] }
```

403 on cross-tenant or wrong role.  
410 on expired client tokens/links.

---

## Compatibility

During transition:
- `/workspaces` remains as alias → `/clients`
- Legacy `/posts` create still works for Stub E2E until Content→Publish bridge ships
- Flag `FEATURE_WORKFLOW_REQUIRED` later forces all publishes through engine
