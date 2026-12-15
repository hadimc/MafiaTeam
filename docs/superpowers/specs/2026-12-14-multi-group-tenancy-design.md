# Multi-Group Tenancy Design

**Date:** 2026-12-14  
**Status:** Approved for planning  
**Product term:** Group (گروه) — not “org” / “tenant” in UI copy

## Goal

Turn MafiaTeam from a single club into a multi-group platform so anyone can sign up, create a Group, become its admin, and invite players. Existing club data becomes one Group: **مافیا بازان قهار**. The web app remains the source of truth and should stay API-friendly for a future mobile client.

## Existing-user UX (hard constraint)

**Regular members and Group admins of مافیا بازان قهار who only belong to that one Group must see essentially the same UI/UX as today.**

- Login → land on the familiar dashboard / flows (no forced Group picker)
- One membership → auto-select that Group; **do not** show a Group dropdown until the user has 2+ Groups
- Member screens (events, role reveal, narrator, rankings, profile) keep the same shape and navigation
- Group admin screens stay the same product surface (users, events, scenarios, rules, AI); only the security model behind them changes (`requireGroupAdmin` + `groupId` scope)
- New surfaces (open signup, create Group, Group switcher, platform super-admin) must not interrupt the single-Group incumbent path

Small, non-blocking additions are OK only if they don’t change the primary flows (e.g. an optional Group name in settings). Do not redesign chrome, reorder the member dashboard, or add multi-Group friction for one-Group users.

## Non-goals (v1)

- Subdomains or `/o/[slug]/...` URL prefixes
- Public join codes / open join without invite
- Billing or plans
- Full mobile native app (design must not block it)
- Captcha on login
- Moving off Fly or off SQLite-on-volume (no Postgres / LiteFS / multi-machine DB for v1)

## Decisions summary

| Topic | Decision |
|---|---|
| Tenancy style | Shared SQLite DB; `groupId` on group-owned rows; **active Group in session** |
| Who creates Groups | Any logged-in user with verified email |
| Membership | Users may belong to many Groups and switch |
| Join existing Group | Admin invite by email (same product feel as today) |
| Isolation | Full: events, roster, scenarios, house rules, AI settings, rankings per Group |
| Platform role | `isSuperAdmin` for Mafia Platform above Group admins |
| Accounts | Open signup + captcha + DoS rate limits |
| Create Group | Captcha + email verification required |
| Login | No captcha; rate-limited |
| Captcha vendor | Cloudflare Turnstile (or env-configurable equivalent) |
| Hosting | Keep **Fly.io** single app + SQLite volume (no Postgres for v1) |
| Incumbent UX | Single-Group existing users: **no meaningful UI/UX change** |

## Deployment (Fly.io)

Multi-Group must ship on the existing Fly topology — not a redesign of hosting.

### Stay as-is

- One Fly app (`mafiabazi`), always-on small VM, `min_machines_running = 1`
- SQLite at `DATABASE_URL=file:/data/prod.db` on the mounted volume (`/data`)
- Prisma migrate on container start (existing `start.sh` pattern)
- Shared-DB tenancy (`groupId` columns) — **do not** move to one-DB-per-Group or multi-region SQLite for v1

### Why this fits

Many Groups on one SQLite file matches current capacity (club-scale). One machine avoids SQLite multi-writer issues. Path-prefix / subdomain tenancy is out of scope partly to avoid Fly cert/DNS complexity.

### New production config (secrets / env)

| Variable | Purpose |
|---|---|
| `SESSION_SECRET` | Existing — session JWT |
| `APP_URL` | Existing — invite / verify / reset links must use the public Fly URL |
| `SMTP_*` / `MAIL_FROM` | Required in prod for signup email verification and invites |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` (or equivalent) | Captcha on signup + create Group |
| `SUPER_ADMIN_USERNAME` or seed flag | Bootstrap platform super-admin on first deploy / migrate |

### Deploy constraints for implementers

1. Schema migration that creates Group **مافیا بازان قهار** and backfills `groupId` must be safe to run against the live `/data/prod.db` volume (idempotent or one-shot Prisma migration).
2. Do not require a second machine, LiteFS, or Postgres to enable multi-Group.
3. Captcha and SMTP must work in production; local/dev can use test keys / optional SMTP with documented fallbacks that never weaken prod checks.
4. After deploy, verify: login, Group switch, create Group (captcha + verified email), invite, and that admin routes remain Group-scoped on the Fly URL.

## Data model

### User (global account)

- Keep global unique `username` and `email`
- Remove `isAdmin`
- Add `emailVerifiedAt DateTime?`
- Add `isSuperAdmin Boolean @default(false)` — platform owner, not a Group role

### Group

- `id`, `name`, `nameEn`, `slug` (unique), `createdAt`, `createdById` (optional FK to User)
- Optional later: `suspendedAt` for super-admin

### GroupMembership

- `userId`, `groupId`, `role` (`admin` | `member`), `createdAt`
- `@@unique([userId, groupId])`

### Group-scoped resources

Add `groupId` (required FK) to:

- `Event`
- `Scenario`
- `HouseRule`
- `AiSettings` — change from single global row to **one row per Group** (drop hard-coded `id = "default"`; use Group as scope)

Games, registrations, narrators, etc. remain under `Event` and inherit isolation.

### Uniqueness

- Event `slug` unique **per Group** (`@@unique([groupId, slug])`), not globally
- Scenario names unique **per Group** where uniqueness exists today

### Migration from single-club

1. Create Group **مافیا بازان قهار** (suggested slug: `ghahar`)
2. Attach all existing Events, Scenarios, HouseRules, AiSettings to it
3. For every User: create `GroupMembership` — `admin` if former `isAdmin`, else `member`
4. Drop `User.isAdmin`
5. Seed/env: mark platform owner as `isSuperAdmin`
6. Existing users: set `emailVerifiedAt` to a non-null value for migrated accounts so they are not locked out of Create Group

## Session & Group switching

Session cookie carries authenticated user identity plus **`activeGroupId`**.

After login / app open:

| Memberships | Behavior |
|---|---|
| 0 Groups | No active Group; show create-Group / waiting-for-invite home |
| 1 Group | Set that Group as `activeGroupId` automatically |
| 2+ Groups | Show Group dropdown (گروه); selection sets `activeGroupId` |

Group switcher lives in the app shell (header/settings), not only in admin.

Switching Group is a dedicated authenticated server action: re-check membership, then update session. UI alone never defines authorization.

## Auth & Group lifecycle

### Open signup

- Register with username, email, password
- **Captcha required**
- Rate limits / DoS protection on signup endpoints
- `emailVerifiedAt` stays null until email confirmation link succeeds

### Login

- Username/password as today
- **No captcha**
- Rate-limited against brute force / DoS

### Create Group

Requires all of:

1. Authenticated user
2. `emailVerifiedAt` set
3. Captcha success

Then:

1. Create `Group`
2. Create `GroupMembership(role=admin)` for creator
3. Set session `activeGroupId` to the new Group
4. **Clone a small default scenario pack** (and minimal house rules if needed) so a new Group is usable immediately

### Invite members

- Active Group’s admin invites by email (existing invite UX)
- Existing account → add membership to that Group
- New email → invite token → set password → membership in that Group
- No public join codes in v1

### Roles

| Role | Powers |
|---|---|
| Member | Dashboard, events, play/narrate within active Group |
| Group admin | Users, events, scenarios, rules, AI for **active Group only** |
| Platform super-admin | Cross-Group platform tools (list Groups; suspend later). Does not replace Group admin for day-to-day hosting unless also a member |

`requireGroupAdmin()` replaces `requireAdmin()`.  
`requireSuperAdmin()` gates platform routes (e.g. `/platform`).

Narrator rights remain per-event, and the event must belong to the active Group.

## Server-side isolation (mandatory)

Authorization is **backend-enforced**. The UI is not a security boundary.

Hard rules:

1. Sensitive actions do **not** trust a client-supplied `groupId` as the scope of work.
2. Scope comes from session `activeGroupId`, after verifying the user still has a **membership** in that Group.
3. Resource operations (event, scenario, user invite target, AI settings, etc.) load the row and assert `resource.groupId === activeGroupId` (and membership). Mismatch → same response as not found (no cross-Group existence leak).
4. Super-admin platform tools are the only cross-Group path, and only behind `requireSuperAdmin()`.
5. Rankings and dashboard stats use the active Group only.

## Surfaces (v1)

- Signup (+ captcha), email verification, login (rate-limited)
- Post-login 0 / 1 / many Group flows + Group switcher
- Create Group (+ captcha, verified email)
- Group-scoped admin invite / users / events / scenarios / rules / AI
- Super-admin Group list (suspend can follow)
- Existing event/game/narrator screens keep their shape; data is Group-scoped

## Errors

- Create Group without verified email → clear “verify email first”
- Captcha failure / rate limit → generic retry message (no enumeration)
- Foreign or stolen resource ids → not found
- Last Group admin cannot demote or remove themselves

## Testing focus

- Membership + active Group scoping on queries and server actions
- Cannot read/write another Group’s resources by id
- Captcha required on signup and create Group; absent on login
- Login auto-select (1 Group) vs dropdown (many) vs empty state (0)
- Migration maps former admins and attaches legacy data to مافیا بازان قهار

## Future mobile

Open signup + Create Group + invite is the same product loop for a downloadable app. Prefer session/token auth and server actions/API routes that already enforce Group membership so a native client can reuse the same rules without special-casing.

## Implementation notes (non-binding)

- Prefer threading `activeGroupId` through `lib/auth` helpers and query helpers rather than sprinkling ad-hoc filters
- Update `docs/mafiateam-app-recipe.md` when implementing so the recipe matches multi-Group reality
- Keep copy bilingual where the app already is; UI term is Group / گروه
