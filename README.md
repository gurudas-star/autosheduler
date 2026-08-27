# AgencyFlow

Agency social scheduling for Instagram Reels, Facebook Reels, and YouTube Shorts — with a **Client Portal** (email/password approve/reject) and AI-assisted captions.

## Verified end-to-end flow

Automated smoke test (`node scripts/e2e-smoke.mjs`) covers:

1. Agency signup  
2. Workspace create  
3. Client portal user create  
4. Stub social accounts  
5. Local video upload  
6. Post → `pending_approval`  
7. Client login → approve  
8. Worker publishes (stub platforms) → `published`

## Stack

| App | Tech |
|---|---|
| `apps/web` | Next.js 14 |
| `apps/api` | NestJS + Prisma + PostgreSQL |
| `apps/worker` | BullMQ + Redis ≥ 5 |
| `packages/shared` | Zod schemas |

## Run locally (Windows)

**Infra already used in this repo:**
- PostgreSQL 17 on `:5432` — user/pass `postgres`/`postgres`, DB `agencyflow`
- Redis 5 portable on `:6380` — start with `powershell -File scripts/start-redis.ps1`

```powershell
# Redis
powershell -File scripts/start-redis.ps1

# Install / generate
npx pnpm@9.15.0 install
npx pnpm@9.15.0 --filter @agencyflow/shared build
npx pnpm@9.15.0 --filter @agencyflow/api prisma:generate
npx pnpm@9.15.0 --filter @agencyflow/api prisma:push

# Start (3 terminals)
npx pnpm@9.15.0 --filter @agencyflow/api build
npx pnpm@9.15.0 --filter @agencyflow/api start
npx pnpm@9.15.0 --filter @agencyflow/web dev
npx pnpm@9.15.0 --filter @agencyflow/worker dev
```

- Web: http://localhost:3000  
- API: http://localhost:4000/health  
- Client portal: http://localhost:3000/client/login  

## Manual product path

1. **Agency** — Sign up at `/signup`  
2. Create a **workspace**  
3. **Client logins** — create email + password for the brand reviewer  
4. **Accounts** — Stub Instagram / Facebook / YouTube  
5. **New post** — upload video, captions, send for approval  
6. Copy **Client portal** link shown after save  
7. **Client** — `/client/login` → Approvals → Approve / Request changes  
8. Worker publishes at schedule (keep worker running)  

## Tests

```powershell
npx pnpm@9.15.0 --filter @agencyflow/api test
npx pnpm@9.15.0 --filter @agencyflow/worker test
node scripts/e2e-smoke.mjs
```

## Docs

See `docs/01-PRD.md`, `docs/02-system-architecture.md`, `docs/03-social-api-integration.md`.
