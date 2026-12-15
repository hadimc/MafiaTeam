# Multi-Group Tenancy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add multi-Group (گروه) tenancy with session `activeGroupId`, open signup + captcha, create-Group, invite-scoped membership, platform super-admin, while keeping single-Group incumbent UX unchanged and Fly+SQLite deployable.

**Architecture:** Shared SQLite DB with `Group` + `GroupMembership`; group-owned rows carry `groupId`. Session holds `activeGroupId` after membership check. Server actions never trust client `groupId` for scope. Migrate legacy club into Group **مافیا بازان قهار** (`ghahar`).

**Tech Stack:** Next.js 16, Prisma 6, SQLite on Fly volume, jose sessions, bcryptjs, nodemailer, Cloudflare Turnstile, existing Vitest/node test style (`*.test.ts`).

## Global Constraints

- Product term: **Group / گروه** (not org/tenant in UI)
- Incumbent UX: one-Group users of مافیا بازان قهار see **no meaningful UI change**; no Group dropdown until 2+ Groups
- Captcha on signup + create Group only; **not** on login
- Backend isolation mandatory; stolen/foreign ids → not found
- Fly: single app, SQLite `/data/prod.db`, no Postgres/LiteFS
- Spec: `docs/superpowers/specs/2026-12-14-multi-group-tenancy-design.md`

## File map

| File | Responsibility |
|---|---|
| `prisma/schema.prisma` | Group, GroupMembership, groupId FKs, User flags |
| `prisma/migrations/...` | Backfill مافیا بازان قهار + drop isAdmin |
| `src/lib/auth.ts` | Session + activeGroupId + requireGroupAdmin/SuperAdmin |
| `src/lib/group.ts` | Membership helpers, slugify, resolve active group |
| `src/lib/captcha.ts` | Turnstile verify (dev bypass when secrets unset) |
| `src/lib/queries.ts` | All list/get scoped by active group |
| `src/server/actions/*.ts` | Group-scoped mutations |
| `src/server/actions/groups.ts` | createGroup, switchGroup |
| `src/server/actions/auth.ts` | signup, login rate limit, verify email |
| `src/components/GroupSwitcher.tsx` | Dropdown only when 2+ Groups |
| `src/app/signup/*`, `src/app/verify/*`, `src/app/groups/new/*`, `src/app/platform/*` | New surfaces |
| `prisma/seed.ts` | Create default Group + memberships |
| `.env.example`, `fly` secrets docs | TURNSTILE_*, SUPER_ADMIN_USERNAME |

---

### Task 1: Schema + safe Fly migration

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20261215000000_multi_group/migration.sql`
- Test: `src/lib/groupScope.test.ts` (schema-level assertions via prisma after migrate in later tasks; this task validates SQL applies)

**Interfaces:**
- Produces: models `Group`, `GroupMembership`; `User.emailVerifiedAt`, `User.isSuperAdmin`; `groupId` on Event, Scenario, HouseRule, AiSettings; no `User.isAdmin`

- [ ] **Step 1: Update Prisma schema**

Replace User admin flag and add models (keep existing relations; wire Group relations):

```prisma
model User {
  id              String    @id @default(cuid())
  username        String    @unique
  email           String    @unique
  passwordHash    String?
  displayName     String
  displayNameEn   String    @default("")
  emailVerifiedAt DateTime?
  isSuperAdmin    Boolean   @default(false)
  enabled         Boolean   @default(true)
  createdAt       DateTime  @default(now())

  createdEvents     Event[]             @relation("EventCreator")
  narrations        EventNarrator[]
  registrations     EventRegistration[]
  gamePlayers       GamePlayer[]
  nightActions      GameAction[]        @relation("ActionActor")
  tokens            AuthToken[]
  memberships       GroupMembership[]
  createdGroups     Group[]             @relation("GroupCreator")
}

model Group {
  id          String   @id @default(cuid())
  name        String
  nameEn      String
  slug        String   @unique
  createdAt   DateTime @default(now())
  createdById String?

  createdBy   User?              @relation("GroupCreator", fields: [createdById], references: [id])
  memberships GroupMembership[]
  events      Event[]
  scenarios   Scenario[]
  houseRules  HouseRule[]
  aiSettings  AiSettings?
}

model GroupMembership {
  id        String   @id @default(cuid())
  userId    String
  groupId   String
  role      String   // "admin" | "member"
  createdAt DateTime @default(now())

  user  User  @relation(fields: [userId], references: [id], onDelete: Cascade)
  group Group @relation(fields: [groupId], references: [id], onDelete: Cascade)

  @@unique([userId, groupId])
}
```

On Event: add `groupId String`, relation to Group, change `slug` to `@@unique([groupId, slug])`.  
On Scenario: add `groupId`, change `nameEn` to `@@unique([groupId, nameEn])`.  
On HouseRule: add `groupId`.  
On AiSettings: remove fixed `id @default("default")`; use `id String @id @default(cuid())`, `groupId String @unique`, relation to Group.

- [ ] **Step 2: Write SQL migration that backfills live Fly DB**

Migration must:

1. Create `Group` / `GroupMembership` tables
2. Add nullable `groupId` columns + new User columns
3. Insert Group name=`مافیا بازان قهار`, nameEn=`Pro Mafia Players`, slug=`ghahar`
4. `UPDATE User SET emailVerifiedAt = createdAt, isSuperAdmin = 0` (then set super-admin via env in seed/start if needed)
5. Backfill memberships from `isAdmin`
6. Set all Event/Scenario/HouseRule/AiSettings.groupId to that Group
7. Recreate AiSettings row(s) if needed (old id `default` → new row with groupId)
8. Make groupId NOT NULL, add FKs/uniques, drop `User.isAdmin`

- [ ] **Step 3: Run migrate locally**

```bash
npx prisma migrate deploy
npx prisma generate
```

Expected: success against local DB (reset/dev DB OK).

- [ ] **Step 4: Commit**

```bash
git add prisma/schema.prisma prisma/migrations/20261215000000_multi_group
git commit -m "Add Group schema and backfill migration for مافیا بازان قهار."
```

---

### Task 2: Auth session + group helpers

**Files:**
- Modify: `src/lib/auth.ts`
- Create: `src/lib/group.ts`
- Create: `src/lib/group.test.ts`

**Interfaces:**
- Produces:
  - `SessionUser`: `{ id, username, displayName, displayNameEn, isSuperAdmin, activeGroupId: string | null, isGroupAdmin: boolean }`
  - `requireUser()`, `requireGroupAdmin()`, `requireSuperAdmin()`, `requireActiveGroup(): Promise<{ user, groupId }>`
  - `listMemberships(userId)`, `resolveActiveGroupId(userId, preferred?)`, `assertMembership(userId, groupId)`, `isGroupAdmin(userId, groupId)`, `setActiveGroup(groupId | null)` via session update

- [ ] **Step 1: Write failing tests in `src/lib/group.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { pickActiveGroupId } from "./group";

describe("pickActiveGroupId", () => {
  it("returns null when no memberships", () => {
    expect(pickActiveGroupId([], null)).toBeNull();
  });
  it("auto-selects the only membership", () => {
    expect(pickActiveGroupId([{ groupId: "g1" }], null)).toBe("g1");
  });
  it("keeps preferred when still a member", () => {
    expect(pickActiveGroupId([{ groupId: "g1" }, { groupId: "g2" }], "g2")).toBe("g2");
  });
  it("falls back when preferred is invalid", () => {
    expect(pickActiveGroupId([{ groupId: "g1" }, { groupId: "g2" }], "gone")).toBe("g1");
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

```bash
npx vitest run src/lib/group.test.ts
```

- [ ] **Step 3: Implement `src/lib/group.ts` + update `auth.ts`**

`pickActiveGroupId` pure helper as above.  
`getSessionUser` loads user, memberships, resolves activeGroupId from cookie claim + membership check, sets `isGroupAdmin` from active membership role.  
Replace `requireAdmin` with `requireGroupAdmin` (redirect `/dashboard` if not admin of active group).  
Add `requireSuperAdmin`, `requireActiveGroup`.

Keep temporary export alias `requireAdmin = requireGroupAdmin` only if needed during partial migration; remove before finishing Task 4.

- [ ] **Step 4: Tests pass; commit**

```bash
npx vitest run src/lib/group.test.ts
git add src/lib/group.ts src/lib/group.test.ts src/lib/auth.ts
git commit -m "Add active Group session helpers and requireGroupAdmin."
```

---

### Task 3: Scope queries + AI settings by group

**Files:**
- Modify: `src/lib/queries.ts`
- Modify: `src/server/aiJudge.ts`
- Create: `src/lib/queries.group.test.ts` (or extend with unit tests that mock less — prefer testing helpers that build `where: { groupId }`)

**Interfaces:**
- Consumes: `requireActiveGroup` / `activeGroupId` from auth
- Produces: every list/get for events, scenarios, users-in-group, house rules, AI settings filtered by `groupId`

- [ ] **Step 1: Change query functions to require `groupId: string` parameter** (explicit, not hidden global) e.g. `listEvents(groupId)`, `listUsersInGroup(groupId)`, `getEventBySlug(groupId, slug)`.

- [ ] **Step 2: Update all call sites** (app pages) to pass `activeGroupId` from `requireUser`/`requireActiveGroup`.

- [ ] **Step 3: AiSettings** — `findUnique({ where: { groupId } })` / upsert by groupId.

- [ ] **Step 4: Commit**

```bash
git commit -m "Scope queries and AI settings to active Group."
```

---

### Task 4: Scope server actions (events, users, scenarios, rules, games, ai)

**Files:**
- Modify: `src/server/actions/events.ts`, `users.ts`, `scenarios.ts`, `rules.ts`, `ai.ts`, `games.ts`
- Create: `src/server/actions/groupIsolation.test.ts` for pure assert helpers if extracted

**Interfaces:**
- Consumes: `requireGroupAdmin()`, `requireActiveGroup()`
- Pattern for every mutation:

```ts
const { user, groupId } = await requireActiveGroup();
await requireGroupAdmin(); // or check role
const event = await prisma.event.findFirst({ where: { id: eventId, groupId } });
if (!event) throw notFoundOrReturn;
```

- [ ] **Step 1: users** — invite adds `GroupMembership` for active group; `isAdmin` checkbox → membership `role`; last-admin check counts memberships with role admin in that group; list users via memberships.

- [ ] **Step 2: events/scenarios/rules/ai/games** — replace `requireAdmin` + add `groupId` on creates; find by id+groupId.

- [ ] **Step 3: UI types** — replace `user.isAdmin` with `user.isGroupAdmin` in components (`AppShell`, `DashboardView`, `EventView`, etc.).

- [ ] **Step 4: Commit**

```bash
git commit -m "Enforce Group scope on admin and game server actions."
```

---

### Task 5: Seed + default Group pack helper

**Files:**
- Modify: `prisma/seed.ts`
- Create: `src/lib/groupDefaults.ts` — clone SCENARIO_PRESETS + HOUSE_RULES into a groupId
- Modify: `.env.example` — `SUPER_ADMIN_USERNAME`, Turnstile keys

- [ ] **Step 1: `seedGroupDefaults(groupId)`** creates scenarios/roles/exit cards/house rules for a group (extract from seed loop).

- [ ] **Step 2: Seed creates Group مافیا بازان قهار, memberships, marks `SUPER_ADMIN_USERNAME` as isSuperAdmin, sets emailVerifiedAt on seeded users.**

- [ ] **Step 3: `npx prisma db seed` works.**

- [ ] **Step 4: Commit**

```bash
git commit -m "Seed default Group and shared scenario pack helper."
```

---

### Task 6: Captcha + open signup + email verification

**Files:**
- Create: `src/lib/captcha.ts`, `src/lib/captcha.test.ts`
- Modify: `src/server/actions/auth.ts`
- Create: `src/app/signup/page.tsx`, `src/app/verify/[token]/page.tsx`
- Modify: `src/app/login/page.tsx` — link to signup; rate-limit login
- Modify: `src/lib/tokens.ts` / mail — verify token type `verify`

**Interfaces:**
- `verifyCaptcha(token: string): Promise<boolean>` — in production requires TURNSTILE_SECRET_KEY; in dev if unset, accept `"dev-ok"` only when `NODE_ENV !== "production"`
- `signupAction` — captcha + rate limit + create user (unverified) + send verify email
- `loginAction` — rate limit, no captcha; resolve activeGroupId into session

- [ ] **Step 1: Captcha tests** (mock fetch)

- [ ] **Step 2: Implement captcha + signup + verify pages**

- [ ] **Step 3: Commit**

```bash
git commit -m "Add open signup with Turnstile and email verification."
```

---

### Task 7: Create Group + switch Group

**Files:**
- Create: `src/server/actions/groups.ts`
- Create: `src/app/groups/new/page.tsx`
- Create: `src/components/GroupSwitcher.tsx`
- Modify: `src/components/AppShell.tsx`, dashboard empty state for 0 groups
- Modify: `src/lib/i18n.ts` — Group / گروه strings

**Interfaces:**
- `createGroupAction(formData)` — requireUser, emailVerifiedAt, captcha; create group+admin membership; `seedGroupDefaults`; set activeGroupId
- `switchGroupAction(groupId)` — assert membership; update session only

- [ ] **Step 1: Implement actions + new Group form**

- [ ] **Step 2: GroupSwitcher renders only if memberships.length >= 2**

- [ ] **Step 3: 0-group dashboard CTA: create Group / wait for invite**

- [ ] **Step 4: Commit**

```bash
git commit -m "Add create Group flow and multi-Group switcher."
```

---

### Task 8: Platform super-admin list

**Files:**
- Create: `src/app/platform/page.tsx`
- Create: `src/components/screens/PlatformGroups.tsx`
- Optional: `src/server/actions/platform.ts` list groups

- [ ] **Step 1: `requireSuperAdmin()` page listing Groups (name, slug, member count, createdAt)**

- [ ] **Step 2: Link from shell only when `isSuperAdmin`**

- [ ] **Step 3: Commit**

```bash
git commit -m "Add platform super-admin Group list."
```

---

### Task 9: Isolation tests + recipe/env/Fly checklist

**Files:**
- Create: `src/lib/groupIsolation.test.ts` — document/test `assertSameGroup(resourceGroupId, activeGroupId)` helper used by actions
- Modify: `docs/mafiateam-app-recipe.md` — multi-Group access model
- Modify: `.env.example`
- Modify: README briefly (signup, Groups, Fly secrets)

- [ ] **Step 1: Extract `assertGroupResource(groupId, activeGroupId)` in `src/lib/group.ts`; test mismatch throws/returns false**

- [ ] **Step 2: Update docs**

- [ ] **Step 3: Full test suite + build**

```bash
npx vitest run
npm run build
```

- [ ] **Step 4: Commit**

```bash
git commit -m "Document multi-Group model and harden isolation helpers."
```

---

## Spec coverage checklist

| Spec item | Task |
|---|---|
| Group + membership schema + migrate ghahar | 1 |
| Session activeGroupId; 0/1/many behavior | 2, 7 |
| Full isolation of resources | 3, 4, 9 |
| Open signup + captcha; login no captcha | 6 |
| Create Group + captcha + verified email + defaults | 5, 7 |
| Invite by email into Group | 4 |
| Super-admin | 8 |
| Fly SQLite deployable migration | 1, 9 |
| Incumbent UX unchanged | 7 (switcher hidden for 1 group) |

## Execution

Prefer **subagent-driven-development** (one task per subagent) or **executing-plans** inline.
