# ARCHITECTURE.md — Agency Content & Creative Workflow Platform

**Product codename (current repo):** AgencyFlow → evolving into full **Agency Content, Creative, Approval, Rework & Publishing Platform**

**Status:** Phases 1–8 core API + staff UI (U1–U4), Redis worker (R0), SLA (S1), and visual workflow builder (W1) are live. Remaining: polish + real LinkedIn/SMTP.

**Decisions locked (user):**
1. **Evolve AgencyFlow in place** — keep NestJS / Next.js / Prisma / BullMQ / PostgreSQL / Redis
2. **Map `Workspace` → Client** — same tenant entity; UI/API language becomes “Client”; add CRM fields, departments, contacts, guidelines

---

## 1. Repository inspection (what exists today)

| Layer | Current stack |
|---|---|
| Monorepo | pnpm workspaces |
| Frontend | `apps/web` — Next.js 14 App Router, TypeScript, Tailwind |
| Backend | `apps/api` — NestJS, Prisma, JWT auth |
| Worker | `apps/worker` — BullMQ (publish, analytics sync, token health) |
| Shared | `packages/shared` — Zod DTOs |
| DB | PostgreSQL |
| Queue | Redis **≥5** (7/8 recommended; BullMQ). Local: `REDIS_URL=redis://localhost:6379` |
| Storage | Local disk + S3/R2 abstraction |
| Docs | `docs/01-PRD.md` … `docs/04-cursor-build-plan.md` |

### Already built (reuse)

- Multi-tenant **Agency** (= Organization)
- **Workspace** ≈ Client CRM (brand, package, vault, invoices, campaigns lite)
- Agency + Client portal JWT (separate)
- Simple approval chain (creator → manager → client) — **not** a configurable workflow engine
- Posts + platform targets, Reels / Feed / Shorts publishing (IG/FB/YT)
- Calendar, bulk schedule, notifications table, audit_logs
- AI captions / Brand Brain / insights (provider-coupled to Anthropic today)
- Media upload service

### Gap vs your PRD (must build)

| PRD requirement | Gap |
|---|---|
| Configurable **Workflow Engine** | Only hard-coded approval steps |
| Departments + Content / Creative / QA / Publisher roles | Roles are limited agency roles |
| Content item ≠ social post (copy first, creative later) | Post is publishing-centric |
| Creative versions (never overwrite) | No creative version entity |
| Structured rejection + rework tasks | Status flip + comment only |
| Internal vs client comments | Not separated |
| Tasks + Kanban + SLA / escalation | Lightweight `ClientTask` only |
| LinkedIn publisher adapter | Not present |
| Forgot/reset password | Not present |
| Role-based dashboards | Action Center only (agency-wide) |
| Workflow builder UI | Not present |
| AIQualityService abstraction | Coupled Claude captions |
| Full audit (old/new value) | Basic audit_logs |
| Unlimited versioned rework cycles | Partial (approvals), not full version trail |

---

## 2. Target architecture

```text
┌─────────────────────────────────────────────────────────┐
│  apps/web  (Next.js)                                      │
│  Agency app (role dashboards) + Client portal             │
└───────────────────────────┬─────────────────────────────┘
                            │ REST HTTPS + JWT
┌───────────────────────────▼─────────────────────────────┐
│  apps/api  (NestJS modules)                               │
│  Auth │ Users │ Org │ Clients │ Campaigns │ Content       │
│  Creative │ Tasks │ WorkflowEngine │ Approvals │ Comments │
│  Notifications │ Calendar │ Reports │ AI │ Files │ Audit  │
└───────┬───────────────────┬───────────────────┬─────────┘
        │                   │                   │
        ▼                   ▼                   ▼
   PostgreSQL            Redis/BullMQ      FileStorageService
   (tenant isolation)    (SLA, publish,     (local / S3)
                          escalation)
                            │
┌───────────────────────────▼─────────────────────────────┐
│  apps/worker                                              │
│  PublishingService → FB │ IG │ YT │ LinkedIn adapters     │
│  NotificationDelivery │ SlaEscalation │ Analytics          │
└─────────────────────────────────────────────────────────┘
```

### Separation rules (non-negotiable)

1. **WorkflowEngine** owns status transitions — services call `workflow.transition()`, they never scatter `status = 'x'` for business steps.
2. **PublishingService** is behind an interface — workflow ends at `READY_TO_PUBLISH` / queue insert; publishers are plugins.
3. **FileStorageService** — binaries never in Postgres.
4. **AIQualityService** — provider-agnostic; captions AI can implement this later.

---

## 3. Tenancy model

```text
Organization (Agency)
  ├── Departments (Content, Creative, QA, Accounts, Publishing)
  ├── Users + Roles + Permissions
  ├── Workflow Definitions (templates; assigned per Client)
  └── Clients (← current Workspace)
        ├── Contacts, Brand Guidelines
        ├── Social Accounts
        ├── Campaigns
        ├── Content Items → ContentVersions
        ├── Creative Tasks → CreativeVersions
        ├── Workflow Instances / Tasks
        └── Publishing Queue entries
```

Tenant isolation: every row scoped by `organizationId` (+ `clientId` where applicable). Same Prisma `agencyId` field renamed in domain language to **organization**; DB column can stay `agencyId` during migration for safety, with aliases in services.

---

## 4. Role model (PRD → implementation)

| PRD role | Maps to |
|---|---|
| Super Admin | Platform-level flag on User (rare); org-of-orgs later if needed |
| Organization Admin | `owner` / `admin` today → expand permissions matrix |
| Account Manager | New role `account_manager` |
| Content Team | Dept membership + role `content` |
| Creative Team | Dept + role `creative` |
| Reviewer / QA | Dept + role `qa` / `reviewer` |
| Client | Existing `ClientUser` portal (restricted) |
| Publisher | Role `publisher` |

RBAC: `roles` + `permissions` + `user_roles` (or keep enum roles V1 + permission table V2).  
**Recommend V1:** enum roles + department membership; **V2:** fine-grained permissions.

---

## 5. Workflow Engine (core)

See `WORKFLOW.md` for full design.

Services that change lifecycle **must** call:

```ts
await workflowEngine.transition({
  instanceId,
  action: 'APPROVE' | 'REJECT' | 'SUBMIT' | 'REQUEST_CHANGES' | ...,
  actorUserId,
  comment?,
  visibility: 'internal' | 'client',
});
```

Engine then:
- validates transition + role
- writes audit (old → new)
- creates/updates tasks
- emits notifications
- on REJECT: creates Rejection + Rework task + assigns destination node
- on client APPROVE → may move to Final QA → Publishing Queue

---

## 6. Publishing (decoupled)

```text
Workflow: FINAL_QA_APPROVED
    → PublishingQueueService.enqueue(contentItemId, versionIds, schedule)
    → Worker: PublishingService.publish(queueItem)
         → InstagramPublisher | FacebookPublisher | YouTubePublisher | LinkedInPublisher
```

Current `apps/worker` Meta/YouTube adapters become implementations of `Publisher` interface.

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| Scope explosion | Strict phases in `ROADMAP.md`; no “build everything” |
| Breaking existing Post-publish flow | Keep Posts as publish targets linked from ContentItem; migrate gradually |
| Over-engineered workflow V1 | Ship DB-driven engine + seed templates; builder UI later |
| Client seeing internal data | `Comment.visibility` + portal DTOs strip internal |
| Migration of existing approval_chain | Seed default workflows per client from current chain JSON |

---

## 8. What I will NOT do without your approval

- Large Prisma migration rewriting all Post semantics
- Removing existing stub publishing
- Building visual workflow builder UI in Phase 1
- Changing stack (no new BE framework)

---

## 9. Immediate next step (after your approval)

**Foundation Phase 1 implementation only:**
1. Departments + expanded roles
2. Client (= Workspace) CRM fields: contacts, guidelines, AM assignment, workflow binding
3. Workflow definition tables + engine skeleton + seed “Client A” template
4. Auth: forgot/reset password
5. Seed demo org

Reply **Approve architecture** (and any edits) to start Phase 1 coding.
