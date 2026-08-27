# System Architecture

## 1. High-Level Diagram (text form)

```
                         ┌─────────────────────────┐
                         │        Frontend          │
                         │  Next.js (React) + Tailwind │
                         │  - Agency Dashboard         │
                         │  - Client Approval Portal   │
                         │  (white-label subdomains)   │
                         └───────────┬─────────────┘
                                     │ REST/GraphQL (HTTPS)
                                     ▼
                         ┌─────────────────────────┐
                         │        API Layer          │
                         │  Node.js (NestJS) or       │
                         │  Python (FastAPI)          │
                         │  - Auth (JWT + OAuth)      │
                         │  - Workspace/Client mgmt   │
                         │  - Post CRUD               │
                         │  - Approval workflow logic │
                         └───┬─────────┬─────────┬───┘
                             │         │         │
                 ┌───────────┘         │         └───────────┐
                 ▼                     ▼                     ▼
        ┌───────────────┐   ┌───────────────────┐   ┌──────────────────┐
        │  PostgreSQL     │   │  Redis + Queue      │   │  Object Storage    │
        │  (multi-tenant  │   │  (BullMQ/Celery)    │   │  (S3 / R2)          │
        │  relational DB) │   │  - Scheduled jobs    │   │  - Video/media       │
        └───────────────┘   │  - Retry logic       │   │  - Thumbnails        │
                             └─────────┬───────────┘   └──────────────────┘
                                       ▼
                         ┌─────────────────────────────┐
                         │     Worker Service(s)          │
                         │  - Publish worker (per platform)│
                         │  - AI generation worker         │
                         │  - Analytics sync worker        │
                         └───────┬──────────┬────────────┘
                                 │          │
                     ┌───────────┘          └───────────┐
                     ▼                                  ▼
        ┌─────────────────────────┐         ┌─────────────────────────┐
        │  Social Platform APIs      │         │  AI Provider API           │
        │  - Meta Graph API           │         │  - Claude / OpenAI API      │
        │    (IG Reels, FB Reels)     │         │  - Captions, hooks,         │
        │  - YouTube Data API v3      │         │    repurposing               │
        │    (Shorts upload)          │         └─────────────────────────┘
        └─────────────────────────┘
```

## 2. Recommended Tech Stack (MVP)

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js + TypeScript + Tailwind + shadcn/ui | Fast to build with Cursor, SSR for client portal SEO/perf, good DX |
| Backend API | NestJS (Node/TypeScript) | Structured, modular, good for multi-tenant RBAC, same language as frontend |
| Database | PostgreSQL (Supabase or RDS) | Relational integrity for multi-tenant billing/approval data; supports row-level security |
| Queue/Jobs | Redis + BullMQ | Reliable scheduled publishing, retries, delayed jobs |
| Object storage | Cloudflare R2 or AWS S3 | Video/media storage, signed URLs |
| Auth | Auth.js / Clerk / Supabase Auth | OAuth for social accounts is separate from user auth — keep them distinct |
| AI | Anthropic Claude API (captions, repurposing) | Use tool-use/structured output for reliable JSON caption generation |
| Hosting | Vercel (frontend) + Railway/Fly.io/AWS ECS (backend+workers) | Simple to start, scales later |
| Monitoring | Sentry + Better Stack/Grafana | Errors + uptime, critical since missed scheduled posts = broken trust |

> Alternative stack if your team prefers Python: FastAPI + Celery + PostgreSQL — functionally
> equivalent, swap NestJS/BullMQ accordingly. Pick one before starting in Cursor; don't mix.

## 3. Multi-Tenancy Model

- **Agency** (tenant) → has many **Workspaces** (one per client brand) → each Workspace has
  many **Social Accounts**, **Posts**, **Users (with roles)**.
- Enforce isolation at the query layer: every table with tenant data carries `agency_id` and
  `workspace_id`; use Postgres Row-Level Security policies as a second safety net, not just
  application-layer filtering.
- Client Reviewers are NOT full users — they get a signed, expiring magic-link token scoped to
  one workspace and one approval batch. No password, no full account.

## 4. White-Label Design

- Custom subdomain per agency: `{agency-slug}.yourapp.com`, resolved via middleware that loads
  the agency's branding config (logo, colors, custom domain if on higher tier).
- Client approval portal reads branding from the workspace's parent agency — client never sees
  your platform's name unless you choose to show a "Powered by" footer (configurable).
- Custom domain support (agency's own domain, e.g. `approve.agencyname.com`) via CNAME +
  automated TLS (Vercel/Cloudflare handle this well) — build this in Phase 2, not MVP.

## 5. Publishing Pipeline (the core hard part)

1. User uploads video → stored in object storage, thumbnail generated.
2. User (or AI) writes caption/hashtags per platform, selects schedule time.
3. Post saved as `status: pending_approval` (if approval required) or `scheduled`.
4. If approval required: client gets magic link, reviews, approves → status becomes `scheduled`.
5. BullMQ delayed job fires at scheduled time → Publish Worker picks it up.
6. Publish Worker calls the correct platform API per platform, uploads video, sets caption.
7. Platform APIs are async (especially IG/FB video processing) — worker polls status endpoint
   until "ready," then publishes, then stores the returned post ID.
8. On success: status → `published`, store permalink. On failure: retry with backoff (max 3),
   then status → `failed` + notify account manager.
9. Analytics Worker runs on schedule (e.g. every 6h) to pull engagement metrics per published post.

## 6. Core Database Schema (entities)

```
agencies (id, name, slug, branding_json, plan, created_at)
users (id, agency_id, email, role, created_at)
workspaces (id, agency_id, client_name, timezone, created_at)
workspace_members (workspace_id, user_id, role)
social_accounts (id, workspace_id, platform, external_account_id, access_token_enc,
                  refresh_token_enc, token_expires_at, status)
media_assets (id, workspace_id, storage_url, type, duration_seconds, uploaded_by, created_at)
posts (id, workspace_id, media_asset_id, status, scheduled_at, created_by, ai_generated bool)
post_platform_targets (id, post_id, social_account_id, platform, caption, hashtags,
                        first_comment, platform_post_id, publish_status, published_at, error)
approval_requests (id, post_id, token, expires_at, status, reviewer_email, decided_at)
approval_comments (id, approval_request_id, author, comment, created_at)
ai_generations (id, post_id, prompt, model, output_json, created_at)
analytics_snapshots (id, post_platform_target_id, likes, comments, views, shares, captured_at)
audit_logs (id, agency_id, actor_user_id, action, entity, entity_id, created_at)
```

Store OAuth tokens **encrypted at rest** (e.g., app-level AES-256 via KMS-managed key), never
in plaintext columns.

## 7. Security Notes
- Never store platform API keys/secrets in frontend code — all API calls to Meta/YouTube go
  through your backend.
- Use PKCE OAuth flow for social account connection.
- Rate-limit AI generation endpoints (cost control) and publishing endpoints (avoid platform
  rate-limit bans).
- Log every publish attempt and approval decision for audit/compliance.
