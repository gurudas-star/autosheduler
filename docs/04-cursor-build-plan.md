# Build Plan for Cursor

Work in phases. Each phase = a Cursor session with a clear scope. Don't ask Cursor to build
everything at once — feed it one phase at a time, referencing these docs.

## Phase 0 — Project Setup (½ day)
- Create monorepo: `apps/web` (Next.js), `apps/api` (NestJS), `apps/worker` (BullMQ workers),
  `packages/shared` (shared types/DTOs).
- Set up `.cursorrules` (see companion file) so Cursor knows your stack conventions.
- Set up PostgreSQL (Supabase for fastest start), Redis (Upstash for serverless-friendly Redis).
- Cursor prompt to start with:
  > "Set up a pnpm monorepo with apps/web (Next.js 14 + TypeScript + Tailwind + shadcn/ui),
  > apps/api (NestJS + TypeScript + Prisma), apps/worker (Node + BullMQ), and packages/shared
  > for shared TypeScript types. Add a root tsconfig and eslint config shared across packages."

## Phase 1 — Auth, Agencies, Workspaces (2–4 days)
- Implement agency signup, user auth (email/password + magic link for client reviewers).
- Prisma schema for `agencies`, `users`, `workspaces`, `workspace_members` from architecture doc.
- Build agency dashboard shell: sidebar with workspace switcher.
- Cursor prompt:
  > "Using the schema in docs/02-system-architecture.md section 6, generate a Prisma schema
  > for agencies, users, workspaces, and workspace_members with proper relations and indexes.
  > Then scaffold NestJS modules (controller/service/DTOs) for CRUD on agencies and workspaces,
  > with RBAC guards per docs/01-PRD.md section 3."
- Checklist: agency can sign up, create workspaces, invite team members with roles.

## Phase 2 — Social Account Connection (3–5 days)
- Implement Meta OAuth flow and YouTube OAuth flow per docs/03-social-api-integration.md.
- Encrypt/store tokens; build "Connect Account" UI per workspace.
- Cursor prompt:
  > "Implement an OAuth connection flow for Meta (Instagram/Facebook) following the flow in
  > docs/03-social-api-integration.md section 2. Include token exchange, encryption at rest
  > using AES-256-GCM with a key from env vars, and a weekly cron job (BullMQ repeatable job)
  > that flags tokens expiring within 7 days."
- Checklist: can connect a real (test) IG business account and see it listed as connected.

## Phase 3 — Media Upload & Post Composer (3–5 days)
- Video upload to S3/R2 with signed URLs, thumbnail generation.
- Post composer UI: pick platforms, write/generate caption, schedule time picker.
- Cursor prompt:
  > "Build a post composer page: video upload (signed URL to R2), a caption field per selected
  > platform (IG/FB/YouTube), hashtag input, and a schedule datetime picker. Save as a `posts`
  > + `post_platform_targets` record with status 'draft'."
- Checklist: upload a video, write a caption, save as draft.

## Phase 4 — Scheduling & Publish Worker (4–6 days) — the critical path
- Implement BullMQ delayed jobs keyed to `scheduled_at`.
- Implement the publish worker per docs/03-social-api-integration.md (container-based publish
  for Meta, resumable upload for YouTube).
- Build retry/backoff and failure notification.
- Cursor prompt:
  > "Implement a BullMQ 'publish-post' queue. When a post's status moves to 'scheduled', enqueue
  > a delayed job for scheduled_at. The worker should call platform-specific publish functions
  > (stub these first, then implement Meta container publish and YouTube resumable upload per
  > docs/03-social-api-integration.md). On failure, retry 3x with exponential backoff, then set
  > status to 'failed' and create a notification record."
- Checklist: schedule a post for 2 minutes from now against a real test account, confirm it
  actually publishes.
- **Test this phase thoroughly with real (test/sandbox) accounts before moving on** — this is
  the feature the whole product depends on.

## Phase 5 — Client Approval Workflow (3–4 days)
- Magic-link approval pages (no login), approve/reject/comment.
- Notify account manager on decision.
- Cursor prompt:
  > "Build a public (no-auth) approval page at /approve/[token] that shows the post's video,
  > caption per platform, and Approve/Reject/Comment actions. Validate the token against
  > approval_requests, expire after 7 days, and on decision update post status and log to
  > approval_comments."
- Checklist: generate a link, open in incognito, approve a post, see status update in dashboard.

## Phase 6 — AI Captions (2–3 days)
- Integrate Claude API for caption generation with structured JSON output per
  docs/03-social-api-integration.md section 3.
- Bulk generation queue for multiple videos at once.
- Cursor prompt:
  > "Add an 'AI Generate' button in the post composer that calls the Anthropic API with the
  > workspace's brand voice profile and the video brief, requesting structured JSON captions
  > per platform (see docs/03-social-api-integration.md). Show 3 variants the user can pick
  > or edit before saving."
- Checklist: generate captions for a real video brief, edit, save.

## Phase 7 — Analytics (2–3 days)
- Scheduled worker pulls engagement metrics per published post.
- Simple analytics dashboard per workspace.

## Phase 8 — White-Label & Billing (Phase 2 of the product, not MVP)
- Subdomain/branding middleware, custom domains, Stripe billing tiers.

## General Cursor Workflow Tips
- Keep these docs in the repo (e.g. `/docs`) and reference them by path in prompts — Cursor
  reads referenced files for context, which keeps output consistent with your actual schema.
- After each phase, ask Cursor to write/update tests for the critical paths (especially the
  publish worker) before moving to the next phase.
- Use a `CHANGELOG.md` and commit after each working phase — this product has a lot of moving
  external-API parts, and small working increments save debugging time later.
