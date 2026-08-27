# AgencyFlow — User Manual

**Who this is for:** anyone new to the software — agency owner, staff, or client.  
**What this software is:** a shared factory for social content. Copy, design, QA, client approval, and publishing live in one place instead of WhatsApp and spreadsheets.

Password for all **demo** accounts: `Demo1234!`

| App | Address | Who logs in here |
|---|---|---|
| Staff app | http://localhost:3000/login | Agency team |
| Client portal | http://localhost:3000/client/login | Brand / client people only |

**Never mix the two.** Staff and clients use different login pages. Always **Log out** before switching people.

---

## 1. How work moves (the whole story)

One **content piece** (a reel, post, or short) walks a **workflow**. Nobody skips ahead by chatting. The system only moves when the right person clicks the right button.

**Standard path (Template A — used for Client A):**

```text
1. Content writes caption / copy
2. QA approves the copy  (or sends it back)
3. Creative uploads the visual / video
4. QA approves the visual  (or sends it back)
5. Account Manager checks the package
6. Client (Priya) approves or requests changes
7. Final QA
8. Publisher / queue  →  live
```

**Shorter path (Template C — used for Client C):** fewer QA steps. Same idea.

If anyone clicks **Request changes**, work goes **back**. Old versions (V1, V2, V3) stay in history. AI never auto-publishes. The client never sees internal staff comments.

---

## 2. Demo logins (who is who)

| Role | Email | What they do in real life |
|---|---|---|
| Owner | owner@demo.agency | Runs the agency: members, workflows, reports, billing |
| Account manager | am@demo.agency | Owns the client relationship; sends work to the client |
| Content | content@demo.agency | Writes captions and copy |
| Creative | creative@demo.agency | Designs / uploads visuals and video |
| QA | qa@demo.agency | Approves copy and creative; final check before publish |
| Publisher | publisher@demo.agency | Schedules and ships posts to social platforms |
| Client — Priya | priya@client-a.com | Brand contact for **Client A** (full pipeline) |
| Client — Sam | sam@client-c.com | Brand contact for **Client C** (lighter pipeline) |

---

## 3. Staff app — every tab explained

After staff login you see a **left sidebar** (on a phone: ☰ menu, plus a bottom bar).

**+ New post** at the top of the sidebar opens the **Composer** for the client currently selected under **Clients**.

Click a name under **Clients** to open that client’s hub (CRM, campaigns, accounts, and so on).

---

### 3.1 Home (`/dashboard`)

**Use for:** “What needs me today?”

**What you see**

- Greeting and your **role** (owner, QA, publisher, …)
- **Numbers** for your role (open tasks, queue, failed publishes, …)
- **Today’s schedule**
- **Shortcuts** to Content, Board, Publishing, Reports, Calendar, Add client
- **Attention** (client waiting, failed posts, reconnect social, unread alerts)
- **Clients** list

**What to do**

1. Scan the numbers. Red / warning rows need action.
2. Use **Open board** or **Content** to work items.
3. Use **+ New post** only when you mean to draft a social post in Composer.

Different roles see different numbers. That is normal.

---

### 3.2 Content (`/content`)

**Use for:** the list of all content pieces (copy + workflow), not the calendar.

**What you see**

- Search box (title / caption)
- Rows: title, client name, **status** (which workflow step), platform

**What to do**

1. Search or scroll to the piece.
2. Click the row → **content detail** (this is where almost all work happens).
3. Create new pipeline content from the client hub or by starting work for that client (owner/AM/content typically create items).

**Status examples:** `CONTENT`, `CONTENT_REVIEW`, `CREATIVE`, `CLIENT_APPROVAL`, `PUBLISH`. That word is “where the baton is now.”

---

### 3.3 Content detail (`/content/[id]`) — the most important screen

**Use for:** writing, uploading, commenting, approving, sending to client, QA, publish.

**What you see**

- Title, client, current step
- **Pipeline timeline** (done / current / upcoming)
- Caption / hashtags / CTA (content versions)
- Creative file versions
- **Comments** (internal vs client-visible)
- **Action buttons** that match *your role* and *this step only*

**Buttons you may see (not all at once)**

| Button | Who typically clicks it | When | What happens |
|---|---|---|---|
| **Submit for review** | Content | Copy is ready | Moves to Content Review (QA) |
| **Approve copy** | QA | Copy is good | Moves to Creative |
| **Request changes** | QA / AM / Final QA | Something is wrong | Goes back (usually Creative or Content). You must type a **reason**. A **new version** is required before resubmit. |
| **Submit creative** | Creative | File uploaded | Moves to Creative Review |
| **Approve creative** | QA | Visual is good | Moves to Account Manager |
| **Send to client** | Account manager | Package is ready for the brand | Priya/Sam see it in the **client portal** |
| **Send back for rework** | Account manager | Not ready for the brand | Returns to Creative |
| **Complete QA → publish queue** | QA (final) | Client already approved | Enters publishing queue |
| **Mark published** | Publisher | At PUBLISH step | Completes the workflow |

**Comments**

- **Internal:** staff only. Clients cannot read these.
- **Client:** the brand *can* see these. Do not put salary, strategy fights, or “the client is wrong” here.

**AI QA:** QA/staff can run a quality check. It flags issues; it does **not** publish.

If you do not see a button, you are not the person for this step (or the piece is waiting on the **client**). Use **Board** to see whose court it is.

---

### 3.4 Board (`/board`)

**Use for:** daily standup — everything in flight, by **pipeline stage**.

**What you see**

- Columns such as Content, Content Review, Creative, Account Manager, Client Approval, Final QA, Publish
- Filters: **client** and **Assigned to me**
- Cards: title, client, assignee, due date (overdue highlighted)

**What to do**

1. Filter **Assigned to me** in the morning.
2. Click a card → content detail → do your action.
3. Do **not** drag cards to skip steps. Movement only happens through the buttons on content detail.

---

### 3.5 Workflows (`/workflows`) — owner / admin mainly

**Use for:** designing *how* work flows for each client. Staff do not need this every day.

**List page**

- All templates (Template A — Standard, Template C — Lightweight, clones)
- **Create** a blank workflow (starts with Start + End)
- **Ensure templates A & C** (puts demo templates back if missing)
- **Clone** (safe copy)
- **Bind client** — attach a template to Client A / Client C / …

**Builder (`/workflows/[id]`)**

- Boxes = steps (role, department, SLA hours, client-visible)
- Arrows = actions (`SUBMIT`, `APPROVE`, `REQUEST_CHANGES`, …)
- Dashed orange arrows = **rework** (send back)
- Click a box or arrow to edit or delete
- **Add node** / **Add transition** on the right

**Important lock:** if any content is **currently running** on this template, you cannot edit the graph. Click **Clone to edit**, then bind the clone to a client. That protects work already in progress.

**Who should use this:** Owner or Admin. Account managers may **bind** a client to a workflow. Others can look, not redesign.

---

### 3.6 Publishing (`/publishing`)

**Use for:** after Final QA — items waiting to go live.

**What you see**

- Queue rows: client, title, platform, status, scheduled time

**What to do (Publisher)**

1. Open the queue daily.
2. **Schedule** (demo: often “in 5 minutes”) or retry failed items.
3. Confirm status: scheduled / publishing / published / failed.

**Honest limit for demos:** LinkedIn is a **stub**. Instagram / Facebook / YouTube need real developer apps for a live post. Failed rows are still useful to show “we don’t lose the job.”

---

### 3.7 Calendar (`/calendar`)

**Use for:** “What goes out this week?” for AM and Publisher.

**What you see**

- Posts by date
- Filters: platform, status, workflow status

**What to do**

- AM: check the week with the client in mind.
- Publisher: confirm times before the slot.
- Click through to the post / workspace if you need to fix something.

---

### 3.8 Composer (`/workspaces/[client]/composer`)

**Use for:** drafting a **social post** (caption per platform, media, schedule) for one client.

**What to do**

1. Select the client (sidebar **Clients**, or open the client hub then Composer).
2. Write captions, pick platforms, attach media.
3. Save / schedule according to the form.
4. If the client requires approval, the post still follows approval rules — do not treat Composer as a bypass of the content workflow.

**+ New post** in the sidebar uses whichever client is currently selected.

---

### 3.9 Bulk schedule (`/bulk`)

**Use for:** scheduling **many** posts at once (campaign dumps), not one-off copy review.

Use when the AM or publisher has a spreadsheet-like batch. For a single reel through QA + client, use **Content** + workflow instead.

---

### 3.10 Approvals (`/approvals`)

**Use for:** older **internal approval chain** on posts (creator → manager → client style), separate from the big Template A engine.

**What to do**

- Staff with a pending step approve or reject here.
- Day-to-day pipeline work for Template A lives on **Content detail** and **Board**, not this list.
- Per-client chain settings also exist under the client hub → **Approval chain**.

If you are demoing the full factory (Content → QA → Creative → AM → Priya), stay on **Board / Content**. Open **Approvals** only if you are showing the simpler post chain.

---

### 3.11 Automations (`/automations`)

**Use for:** “when X happens, also do Y” (notify, Slack stub, report, auto-publish hooks).

**What to do (owner / AM)**

- Create a named automation and pick a trigger (e.g. client approved).
- Enable / disable with the toggle.

Treat this as **rules on top of** the workflow, not a replacement for human approve. Auto-publish without a human is not the intended demo story.

---

### 3.12 Reports (`/reports`) — owner, admin, account manager

**Use for:** agency health, not daily tasking.

**Tabs**

| Tab | Meaning |
|---|---|
| **Productivity** | How much content was created / completed in 7 / 30 / 90 days |
| **Approvals** | Approve vs request-changes volume and recent decisions |
| **Publishing** | Published vs failed, by platform |
| **Team** | Who completed tasks, touched content, made decisions |

**What to do**

- Owner: monthly review with the team.
- AM: see if a client is stuck in revisions.

Content / Creative / QA / Publisher usually skip this screen.

---

### 3.13 Notifications (`/notifications`)

**Use for:** pings — you were assigned, mentioned, the client decided, **SLA overdue**.

**What to do**

1. Open unread items.
2. Click through to the content piece.
3. Act on the Board / content detail.

Email in demo mode is often a **stub** (logged, not a real inbox). The in-app list is the source of truth.

---

### 3.14 Billing & domains (`/settings/billing`)

**Use for:** owner — plan, branding, custom domain, “powered by” footer.

**What to do**

- Save agency branding.
- Checkout is only live if Stripe price IDs are configured; otherwise you will see “not configured.”

Staff other than owner/admin can ignore this tab.

---

## 4. Client hub (click a client in the sidebar)

URL pattern: `/workspaces/[id]/…`

This is **one brand**. Use it to run that relationship, not to approve a single caption (that is Content detail).

| Link / area | What it is | Who uses it |
|---|---|---|
| Client home | Name, package, monthly Reels/Posts/Shorts progress, recent posts, social accounts | AM, owner |
| **+ New post** | Composer for this client | AM, creator, publisher |
| **Edit CRM** | Industry, tone, notes, brand voice, colors, timezone | AM, owner |
| **Campaigns** | Group content under a campaign name | AM, content |
| **Library** | Saved assets / folders | Creative, content |
| **Accounts** | Connect Instagram, Facebook, YouTube, LinkedIn (OAuth) | Owner, AM, publisher |
| **Tasks** | Lightweight client to-dos (not the workflow Board) | AM |
| **Vault** | Files / credentials vault for the client | AM, owner |
| **Invoices** | Client invoices | Owner, AM |
| **Inbox** | Messages / inbox for that client | AM |
| **Analytics / Insights** | Performance snapshots | AM, owner |
| **Brain** | Brand memory / notes for AI tone | AM, content |
| **Repurpose** | Turn one asset into other formats | Content, creative |
| **Reports** (client) | Client-facing report records | AM |
| **Approval chain** | Simple creator → manager → client steps for posts | AM |
| **Client logins** | Invite / see portal users (Priya, Sam) | Owner, AM |

If a social account shows **needs reconnect**, the publisher or owner must reconnect it under **Accounts** or the dashboard **Attention** row.

---

## 5. Client portal (Priya / Sam)

**Login:** http://localhost:3000/client/login  
**Not** the staff login.

The client **cannot** see: other clients, staff roster, internal comments, workflow builder, reports, billing.

### 5.1 Dashboard

Counts: waiting for you, already approved, upcoming, published.  
**What to do:** click a pending item, or use **Pending review**.

### 5.2 Pending review (`/client/content`)

List of pieces waiting for **your** yes/no.  
**What to do:** open one.

### 5.3 Content detail (client)

**What you see:** title, caption, hashtags, creative preview, simple steps that are allowed to be client-visible.

**Buttons**

| Button | Meaning |
|---|---|
| **Approve** | “This can go live after final QA / publish.” |
| **Request changes** | “Fix this.” Type why. Agency gets it back (usually Creative). |

You may add a **client comment**. You will not see staff-only threads.

### 5.4 History

Everything you already decided. Use it to recall “did we approve the Diwali reel?”

**Log out** when the demo switches back to staff.

---

## 6. User-by-user: exact daily playbook

### 6.1 Owner

**Goal:** the agency runs; templates and numbers are healthy.

1. **Home** — failed publishes, reconnects, unread.
2. **Workflows** — Template A vs C; bind the right template to each new client.
3. **Reports** — weekly/monthly.
4. **Billing & domains** — branding.
5. **Clients → Edit CRM / Accounts / Client logins** — onboard a brand.
6. You *can* click any workflow button (owner override). Prefer not to steal QA’s job in a demo unless you are showing power.

**Tabs you live in:** Home, Workflows, Reports, Billing, Clients.  
**Tabs you rarely need:** Composer, Bulk (delegate).

---

### 6.2 Account manager

**Goal:** the client is happy and work is not stuck.

1. **Home** / **Board** — anything sitting on Account Manager or Client Approval too long.
2. Open the piece → check copy + creative.
3. **Send to client** when ready. Tell Priya it is in her portal (in production, email would ping; in demo, log in as Priya).
4. If not ready: **Send back for rework** + reason.
5. **Client hub** — package progress, CRM notes, campaigns.
6. **Calendar** — this week’s outgoing posts.
7. **Reports** (optional) — revision load.

**You do not** usually write first-draft copy or upload the master visual (Content and Creative do).

---

### 6.3 Content writer

**Goal:** get copy into QA.

1. **Board** → filter Assigned to me, column **Content**.
2. Open the piece. Write caption, hashtags, CTA. Save version if the form requires it.
3. **Submit for review**.
4. If QA **requests changes**, you will see a **version gate** — edit and submit again (V2).
5. **Library / Brain / Repurpose** on the client hub if you need brand voice or assets.

**You do not** send to the client or hit publish.

---

### 6.4 Creative

**Goal:** attach the visual and submit.

1. **Board** → **Creative**.
2. Open the piece. Upload file / new version.
3. **Submit creative**.
4. After client or QA bounce-back: upload **new version**, then submit again. Never silently replace history.

**You do not** approve the client or schedule Instagram.

---

### 6.5 QA

**Goal:** quality gate. You appear **three times** on Template A: copy review, creative review, final QA.

1. **Board** — Content Review, Creative Review, Final QA columns.
2. Open the piece. Read copy / look at file. Optional: run **AI QA**.
3. **Approve copy** or **Approve creative**, or **Request changes** + reason.
4. After Priya approves: **Complete QA → publish queue**.

**You do not** rewrite the whole caption as a new author (leave that to Content) unless your agency process says so.

---

### 6.6 Publisher

**Goal:** it actually goes out.

1. **Publishing** queue.
2. **Calendar** for the week.
3. Schedule / retry / confirm **published** or **failed**.
4. **Accounts** on the client hub if a platform is disconnected.
5. On the PUBLISH workflow step you may **Mark published** if the UI shows it.

**You do not** invent captions or wait in Client Approval — that is AM + Priya.

---

### 6.7 Client (Priya or Sam)

**Goal:** protect the brand in minutes, not meetings.

1. Client login → **Pending review**.
2. Open item → watch/read → **Approve** or **Request changes**.
3. **History** if you need past decisions.
4. Stop. You never use staff Board, Workflows, or Billing.

Sam’s Client C path is shorter (fewer QA steps). Same portal, fewer agency hands.

---

## 7. First-week checklist for a new agency user

**Day 1 — watch one piece travel**

1. Owner: show **Workflows** Template A (boxes and arrows).
2. Content: create/open a Client A piece → **Submit for review**.
3. QA: **Approve copy**.
4. Creative: upload → **Submit creative**.
5. QA: **Approve creative**.
6. AM: **Send to client**.
7. Priya (client portal): **Approve**.
8. QA: **Complete QA → publish queue**.
9. Publisher: **Publishing** / **Calendar**.

**Day 2 — your own role only**

- Turn on **Assigned to me** on the Board.
- Work only buttons that appear for you.
- Use **Notifications** instead of asking in chat “is it my turn?”

---

## 8. Common questions

**Why don’t I see Approve?**  
Wrong step, or you are not that role. Look at the timeline on content detail. If it says **Client Approval**, only Priya/Sam can decide.

**Why can’t I edit the workflow?**  
Content is still running on that template. **Clone**, then bind the clone to the client.

**Can the client see our comments?**  
Only comments marked for the client. Internal stays internal.

**What is SLA?**  
Each step has a time budget. If you are late, the system nags you, then the AM/owner. Check **Notifications**.

**WhatsApp / email / LinkedIn live post?**  
Not required for learning the product. Email may be stubbed. LinkedIn publish is stubbed until real apps are connected.

**Two approval systems?**  
- **Workflow engine** (Board + Content detail) = the full factory.  
- **Approvals tab** = simpler post chain. For training, teach the factory first.

---

## 9. Quick map — tab vs person

| Tab | Owner | AM | Content | Creative | QA | Publisher | Client |
|---|---|---|---|---|---|---|---|
| Home | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Portal Home |
| Content / detail | ✓ | ✓ | **main** | **main** | **main** | check | Portal detail |
| Board | ✓ | **main** | **main** | **main** | **main** | ✓ | — |
| Workflows | **main** | bind | look | look | look | look | — |
| Publishing | ✓ | look | — | — | after final | **main** | — |
| Calendar | ✓ | **main** | look | — | — | **main** | upcoming on portal |
| Composer / Bulk | ✓ | ✓ | sometimes | — | — | ✓ | — |
| Approvals | optional | optional | optional | — | — | — | — |
| Automations | ✓ | ✓ | — | — | — | — | — |
| Reports | **main** | ✓ | — | — | — | — | — |
| Notifications | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | (staff only) |
| Billing | **main** | — | — | — | — | — | — |
| Client hub | ✓ | **main** | campaign/library | library | — | accounts | — |
| Client portal | — | — | — | — | — | — | **only home** |

---

*AgencyFlow user manual — keep this file with the project (`docs/USER_MANUAL.md`). Update it when a screen is renamed.*
