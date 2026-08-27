# ROADMAP.md — Phased delivery

Aligned with your PRD §32 Development Method + existing AgencyFlow assets.

**Rule:** Do not start a phase until previous phase is tested and accepted.

---

## Can we do every point?

**Yes — as a phased evolution of this repo**, not a one-shot generation.

| PRD area | Feasible | When |
|---|---|---|
| Multi-org / clients / campaigns | Yes (partially exists) | P1–P2 |
| Departments + full roles | Yes | P1 |
| Content + Creative + versions | Yes | P2 |
| Configurable Workflow Engine | Yes (core investment) | P2–P3 |
| Rejection / rework / unlimited cycles | Yes | P3 |
| Internal vs client comments | Yes | P3 |
| Client portal (restricted) | Yes (exists → expand) | P4 |
| Notifications + templates / email | Yes | P5 |
| Publishing queue + IG/FB/YT (+ LinkedIn) | Yes (partial) | P6 |
| AIQualityService | Yes | P7 |
| SLA / escalation | Yes | P5–P8 |
| Visual workflow builder | Yes | After engine stable |
| WhatsApp / browser push | Later integrations | Post-MVP |
| Exact Kanban + all report packs | Yes | P8 |

---

## Phase 1 — Foundation ✅ *implemented (API + seed; UI deferred)*

- Departments, expanded roles (`account_manager`, `content`, `creative`, `qa`, `publisher`)
- Client mapping (Workspace + contacts + AM + `workflowDefinitionId` placeholder)
- Auth: forgot/reset password, change password
- Audit log: `beforeJson` / `afterJson` / `ip` + `GET /audit`
- `FileStorageService` (local / S3) used by media
- Seed: `pnpm --filter @agencyflow/api prisma:seed` → demo-agency
- Alias API: `GET/POST /clients`

**Exit criteria:** login as each role; clients list/edit; department members; audit write on user create

**Demo logins (password `Demo1234!`):** `owner@demo.agency`, `am@demo.agency`, `content@demo.agency`, `creative@demo.agency`, `qa@demo.agency`, `publisher@demo.agency`

---

## Phase 2 — Core workflow entities ✅ *implemented (API + seed; UI deferred)*

- ContentItem + ContentVersion
- CreativeTask + CreativeVersion
- WorkflowDefinition / Node / Transition / Instance / Task / Event
- Engine: `start` + `transition` (SUBMIT / APPROVE / SEND_TO_CLIENT / COMPLETE_QA / PUBLISH; REQUEST_CHANGES edges seeded for Phase 3)
- Seed templates A & C bound to Client A / Client C
- APIs: `/content`, `/creative`, `/workflows`, `/workflow-tasks`

**Exit criteria:** create content → submit → appears as review task for reviewer role

**Smoke:** login as `content@demo.agency` → `POST /content` → `POST /content/:id/submit` → login as `qa@demo.agency` → `GET /workflow-tasks` shows CONTENT_REVIEW task

---

## Phase 3 — Approval / rejection / rework / comments ✅ *implemented (API + seed; UI deferred)*

- ApprovalDecision + RejectionRecord
- REQUEST_CHANGES / REJECT → rework destination + version gates (new version required before resubmit)
- Internal vs client comments (`Comment.visibility`) + replies + `@email` / mentionUserIds
- Timeline includes decisions; `GET /reviews/history/:contentId`
- Soft-delete comments only (body immutable)

**Exit criteria:** reject creative twice with V1/V2/V3 preserved; AM sees history

**APIs:** `POST /reviews/tasks/:taskId/decide`, `GET /reviews/history/:contentId`, `GET/POST /comments`, `DELETE /comments/:id`

---

## Phase 4 — Client portal ✅ *implemented (API; UI deferred)*

- Restricted client DTOs (no internal comments, no staff team roster)
- Client JWT bridged to WorkflowEngine `CLIENT_APPROVAL` (`APPROVE` / `REQUEST_CHANGES`)
- Content detail with caption + creative preview
- Dashboard: pending / approved / upcoming / published
- History + client-only comments endpoints
- Staff JWT rejects `type: 'client'` tokens

**Exit criteria:** client cannot read internal comments via API

**Client logins (seed):** `priya@client-a.com` / `sam@client-c.com` — password `Demo1234!`

**APIs:**
- `GET /client/dashboard`
- `GET /client/content`, `GET /client/content/:id`
- `POST /client/content/:id/decide`
- `GET /client/content/:id/history`
- `GET/POST /client/comments`

---

## Phase 5 — Notifications

- [x] Event bus from WorkflowEngine / comments / content assign
- [x] `NotificationTemplate` + extended `Notification`
- [x] Stub email (`EMAIL_PROVIDER=stub`) via BullMQ `notify-email`
- [x] In-app rows wired through `NotificationsService.emit`

---

## Phase 6 — Publishing

- [x] `PublishingQueueItem` + ContentItem↔Post bridge
- [x] Workflow PUBLISH node → enqueue Post for worker
- [x] LinkedIn adapter stub
- [x] API: `/publishing/queue` list / enqueue / retry / schedule
- [x] Calendar filters: `platform`, `status`, `workflowStatus`

---

## Phase 7 — AI QA

- [x] `AIQualityService` + provider interface
- [x] Stub provider (deterministic rules)
- [x] vLLM / OpenAI-compatible adapter (`VLLM_BASE_URL` / `VLLM_API_KEY` / `VLLM_MODEL`)
- [x] `AiReview` + `POST /ai/qa/run`, `GET /ai/qa/:id` (issues JSON API; UI deferred)

---

## Phase 8 — Analytics & polish

- [x] Role dashboards — `GET /dashboards/me`
- [x] Reports — productivity / approvals / publishing / team
- [x] Search — `GET /search?q=` + content advanced filters
- [x] Redis ≥5 worker path (R0) — Redis 8 on `:6379`; BullMQ publish + notify-email
- [x] Staff content detail + transitions (U1)
- [x] Richer client portal (U2)
- [x] Pipeline Kanban `/board` (U3)
- [x] Report pages `/reports` (U4) — productivity / approvals / publishing / team
- [x] SLA escalation worker — `sla-escalate` every 5m; `EscalationLog`; `GET /workflow-tasks?overdue=true`
- [x] Visual workflow builder — `/workflows` canvas + CRUD + clone-when-locked + client bind
- Client portal dashboard already shipped in Phase 4

---

## What you should do now

1. **Read** `docs/ARCHITECTURE.md`, `DATABASE.md`, `WORKFLOW.md`, `API.md`, this file  
2. **Decide** any edits (roles, templates, rename Agency→Organization in UI copy)  
3. Reply **Approve architecture — start Phase 1**  
4. After each phase: you UAT; I fix; we mark exit criteria done  

---

## What I will do after approval

Implement **Phase 1 only**, with Prisma migrations, seed, tests for RBAC where applicable, and update CHANGELOG.

I will **not** generate the entire application at once.
