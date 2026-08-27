# AgencyFlow — Product Requirements Document (PRD)

## 1. Problem

Agencies managing short-form video for multiple client brands juggle:

- Manual posting across Instagram Reels, Facebook Reels, and YouTube Shorts
- Client review loops over email/WhatsApp with no audit trail
- Caption writing that doesn’t match each brand’s voice
- Missed publish times that damage client trust

Existing tools (Buffer, SocialBee, Quso, Postiz) either lack agency-grade approval/white-label, or lean too far into AI auto-publish without human control.

## 2. Ideal Customer Profile (ICP)

- Digital / social agencies managing **5–50 client brands**
- Teams with roles: owners, account managers, creators
- Clients who need to approve content before it goes live
- Primary content: short-form video (Reels / Shorts)

## 3. Roles & Permissions

| Role | Scope | Capabilities |
|---|---|---|
| `owner` | Agency | Full agency settings, members, workspaces, future billing |
| `admin` | Agency | Manage members and all workspaces; no billing ownership transfer |
| `manager` | Assigned workspaces | Manage workspace settings, posts, approvals, social accounts |
| `creator` | Assigned workspaces | Create/edit drafts, generate AI captions, schedule (if policy allows) |
| `client_reviewer` | Magic link only | View one approval request; approve / reject / comment — **not a full user account** |

### RBAC rules

1. Every authenticated API call is scoped to the user’s `agency_id`.
2. Workspace actions require membership (or agency `owner`/`admin`).
3. Cross-agency data access is forbidden (application filter + Postgres RLS).
4. Client reviewers authenticate only via signed, expiring approval tokens.

## 4. MVP Must-Haves

1. Agency signup / login (email + password JWT)
2. Workspaces (one per client brand) + team invites with roles
3. Connect Instagram Business, Facebook Page, YouTube channel (official OAuth)
4. Upload short-form video to object storage; post composer with per-platform captions
5. Schedule publish via BullMQ delayed jobs
6. Client magic-link approval workflow
7. AI caption generation (Claude) with human pick/edit — never auto-publish
8. Basic analytics sync (likes, comments, views, shares)
9. Audit logs for publish attempts and approval decisions

## 5. Explicit Non-Goals (MVP)

- Scraping or unofficial browser automation
- Auto-publishing AI captions without human review
- LinkedIn / TikTok / X integrations
- Custom domains / full white-label billing (Phase 8)
- Native mobile apps
- In-app video editing suite

## 6. Post-MVP (Phase 8+)

- `{agency-slug}.yourapp.com` branding middleware
- Custom domains + TLS
- Stripe billing tiers (seats / workspaces)
- Configurable “Powered by AgencyFlow” footer
- Additional social networks

## 7. Success Metrics

| Metric | Target |
|---|---|
| Scheduled publish success rate | ≥ 99% when platform APIs are healthy |
| Time from draft → client decision | Median &lt; 24h |
| Cross-tenant data leaks | Zero (enforced by tests + RLS) |
| AI caption adoption | Captions edited/saved for ≥ 40% of posts using AI |

## 8. Product Name

**AgencyFlow** — agency-first social scheduling with approval and AI-assisted captions.
