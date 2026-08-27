# Social API Integration Guide

Official APIs only. All Meta / YouTube / Anthropic calls run in `apps/api` or `apps/worker` — never from the browser.

## 1. Token Security

- Encrypt access/refresh tokens with **AES-256-GCM** before DB write (`TOKEN_ENCRYPTION_KEY` env var, 32-byte hex).
- Never log raw tokens.
- Weekly BullMQ job flags `social_accounts` with `token_expires_at` within 7 days → status `expiring`.
- Refresh Meta long-lived tokens and Google refresh tokens before expiry when possible.

## 2. Meta (Instagram / Facebook — Reels + Feed)

AgencyFlow supports two Meta content formats:
- **reel** — Instagram Reels / Facebook Reels (video)
- **feed** — Instagram & Facebook timeline posts (photo or video)

### 2.1 OAuth (PKCE)

1. Redirect user to Meta OAuth with scopes:
   - `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`
   - `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`
   - `business_management` (as required by app review)
2. Exchange code → short-lived user token → long-lived token.
3. Resolve IG Business Account ID linked to FB Page; store:
   - `platform`: `instagram` | `facebook`
   - `external_account_id`
   - encrypted tokens + `token_expires_at`

Env vars: `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI`.

### 2.2 Container-based Reels publish

```
1. Create media container
   POST /{ig-user-id}/media
   { media_type: REELS, video_url, caption, share_to_feed? }

2. Poll container status
   GET /{container-id}?fields=status_code
   until FINISHED (or ERROR)

3. Publish
   POST /{ig-user-id}/media_publish
   { creation_id: container-id }

4. Store platform_post_id + permalink
```

Facebook Page Reels follow Page video/Reels publish endpoints with the Page access token.

### 2.3 Feed posts (photo / video)

**Instagram feed**
```
Photo: POST /{ig-user-id}/media { image_url, caption } → media_publish
Video: POST /{ig-user-id}/media { media_type: VIDEO, video_url, caption } → poll → media_publish
```

**Facebook Page feed**
```
Photo: POST /{page-id}/photos { url, caption }
Video: POST /{page-id}/videos { file_url, description }
```

Stories are not in MVP yet.

### 2.4 Errors & retries

- Transient (`rate limit`, `5xx`, processing timeout): retry with exponential backoff (max 3).
- Permanent (`invalid token`, `policy`): mark target `failed`, notify manager, no further auto-retry.

## 3. YouTube Shorts

### 3.1 OAuth

1. Google OAuth with `youtube.upload`, `youtube.readonly`.
2. Store refresh token encrypted; access token refreshed as needed.

Env vars: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`.

### 3.2 Resumable upload

```
1. Initiate resumable session
   POST https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status

2. PUT video bytes to Location URL

3. Set snippet.title, snippet.description (caption), status.privacyStatus
   Shorts: vertical video ≤ 60s; title/description may include #Shorts

4. Store video id as platform_post_id
```

## 4. AI Captions (Anthropic Claude)

### 4.1 Contract

Request structured JSON (tool use or JSON mode). Validate with zod before save.

```json
{
  "variants": [
    {
      "instagram": { "caption": "...", "hashtags": ["..."], "firstComment": "..." },
      "facebook": { "caption": "...", "hashtags": ["..."] },
      "youtube": { "title": "...", "description": "...", "tags": ["..."] }
    }
  ]
}
```

Return **3 variants**. User must pick/edit before save. Never auto-publish.

### 4.2 Prompt inputs

- Workspace brand voice profile (`branding_json` / brand voice fields)
- Video brief (user text)
- Platforms selected
- Tone constraints (no banned claims)

Env: `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (default `claude-sonnet-4-20250514`).

Rate-limit AI endpoints (e.g. 20 req / user / hour).

## 5. Analytics Sync

Every 6 hours, for each `post_platform_targets` with `publish_status = published`:

- Meta Insights / media fields → likes, comments, views, shares
- YouTube videos.list statistics → viewCount, likeCount, commentCount

Write `analytics_snapshots` rows (`captured_at = now()`).

## 6. Queue Names

| Queue | Purpose |
|---|---|
| `publish-post` | Delayed publish at `scheduled_at` |
| `ai-generate` | Caption generation jobs |
| `analytics-sync` | Repeatable every 6h |
| `token-health` | Weekly token expiry scan |
