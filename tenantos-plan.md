# TenantOS — Detailed Build Plan (v1.0)

> **Status:** v1.2 — Pre-1 complete: D1–D8 & §0 defaults locked (Dark Mode added to MVP; `taste-copywriting` integrated in §14). Ready for P0.
> **Source:** `PROJECT.pdf` → Project 2, "TenantOS: Multi-Tenant B2B SaaS Architecture" (MERN, enterprise SaaS & identity management).
> **Workflow:** the detailed 6-step planning workflow — Spec → Architecture decisions → Threat model → UI direction → Plan review → Build milestones.
> **Date:** 2026-12-26
> **Where this lives:** plan-mode file. On approval + switch to Build mode it becomes `spec.md`, `AGENTS.md`, `DESIGN.md`, `plan.md` in the repo root.

---

## 0. Locked decisions (Round 1)

| # | Decision | Answer | Consequence |
|---|---|---|---|
| D1 | Scope | **TenantOS only** (Project 2) | FleetGrid / StreamVault are out of scope |
| D2 | MVP features | **All 5 PDF pillars** | Routing + auth, DB isolation, RBAC + role UI, white-label theming, metered billing |
| D3 | Dev database | **MongoDB Atlas M0** | One `MONGODB_URI` for local dev; automated tests use hermetic `mongodb-memory-server` |
| D4 | Billing mode | **Mock first, Stripe behind flag** | `MockBillingAdapter` is the default; `StripeBillingAdapter` activates only when `STRIPE_SECRET_KEY` is set |
| D5 | Language | TypeScript end-to-end *(locked)* | Strict TS in all workspaces |
| D6 | Styling | Styled Components + CSS variables *(locked)* | Tenant overrides are CSS custom properties on `:root`; platform light/dark surfaces via `[data-theme]` |
| D7 | Domain module | Projects & Tasks *(locked)* | Gives RBAC real resources to guard |
| D8 | Workspace switching | Re-login per subdomain *(locked)* | No cross-tenant SSO or handoff codes; one email can hold different roles in different tenants |
| D9 | Local env facts | Node `v24.15.0`, npm `11.12.1`, git `2.42.0`; **no** mongod, Docker, Redis | No Docker/Redis dependency; in-process cron + in-memory buffers |

**Locked defaults (Pre-1 confirmed):**
1. Projects & Tasks is the domain module (not Tickets/Documents/admin-only).
2. No cross-tenant one-click switch — log in separately on each subdomain.
3. Billing = usage metering + hourly sync + mock/Stripe meter events + webhook + simulated plan switch; no Stripe Checkout/Portal sessions.
4. **Light + Dark Mode toggle** included in MVP (persisted per browser via `localStorage`, respects `prefers-color-scheme` on first visit; tenant brand colors remain AA-checked in both modes).
5. Deploy artifacts: CI workflow included; Docker/Caddy/DNS deploy docs only if you want a live deployment (can't verify Docker on this machine).
6. Seed tenants named `northwind` and `kestrel`.

---

## 1. What we are building

**One-liner:** TenantOS is the multi-tenant control plane for a B2B SaaS — every tenant gets a physically isolated MongoDB database, a white-labeled workspace, dynamic per-tenant role-based permissions, and metered API billing behind wildcard subdomains.

**Domain context (from PROJECT.pdf):** B2B SaaS like Slack/Jira. Subdomain `company-a.tenantos.com` resolves the tenant; Express middleware injects the tenant's isolated DB connection into the request; RBAC checks `Subject → Action → Resource` dynamically; the React dashboard lets tenant admins define granular permissions (e.g. "Can Edit Billing"), invite users, toggle feature flags, and rebrand the workspace.

**Success criteria (measurable, from the PDF's reviews):**

| # | Criterion | How it is proven |
|---|---|---|
| SC1 | `northwind.lvh.me` and `kestrel.lvh.me` resolve distinct tenants and write only to their own database | Integration tests + seeded DBs |
| SC2 | A JWT issued for Tenant A, replayed against Tenant B's host, is rejected | Automated probe (`npm run audit:isolation`) + integration test |
| SC3 | Tenant A cannot read Tenant B documents even with a valid Tenant B token and a foreign document id | Probe returns `404 NOT_FOUND` |
| SC4 | Two subdomains show entirely different branding (name, colors, logo, favicon, title) from the **same React bundle**, with AA contrast | E2E theme check + manual side-by-side |
| SC5 | A tenant admin creates a custom role and toggles granular permissions; access changes immediately (no redeploy, no re-login) | RBAC integration matrix + E2E |
| SC6 | UI hides navigation links/buttons the user lacks permission for; API independently returns `403` | E2E nav check + hand-crafted HTTP request bypassing UI |
| SC7 | Authenticated API calls are counted per tenant/hour; an hourly cron syncs them through the billing adapter (mock by default, Stripe behind flag) and is idempotent | Usage integration tests + billing dashboard |
| SC8 | Invite → accept → login works; admins can assign custom roles and toggle feature flags | E2E flow |
| SC9 | All lint/typecheck/unit/integration/E2E pass; production build succeeds | `npm run verify` |

---

## 2. Step 1 — Spec (becomes `spec.md`)

### 2.1 The five "Why" answers

- **Who is affected:** (a) tenant admins/owners of B2B companies who configure roles, team, branding, billing; (b) tenant members (Managers, Viewers, custom-role holders) whose UI and API access adapt to their permissions; (c) the platform operator (you) who provisions workspaces.
- **Current behavior:** nothing exists — greenfield folder containing only `PROJECT.pdf` (plus one unrelated notes file we leave untouched).
- **Desired behavior:** as Section 1.
- **Why now:** advanced MERN portfolio project (Vol. IV, Project 2); mid-project and final review milestones in the PDF demand a security audit and a theme check.
- **Done signal:** SC1–SC9 above, plus the PDF's two reviews passing.

### 2.2 MVP — 3–5 core features (exactly 5)

| # | Pillar | Scope in MVP | PDF week |
|---|---|---|---|
| F1 | **Tenant resolution, provisioning & auth** | Wildcard subdomain middleware (`Host` → slug → tenant), in-memory 60s tenant cache, root portal to create a workspace on the spot (provisions DB + system roles + owner), `*.lvh.me` dev, tenant-scoped login with short-lived access JWT + host-scoped `HttpOnly` refresh cookie (rotation + reuse detection), logout, `/auth/me`, invite accept, seed script | W1, W2 |
| F2 | **Physical data isolation** | Database-per-tenant (`tenantos_<slug>`), bounded-LRU Mongoose connection pool with idle eviction, per-connection model factory, request-scoped tenant DB accessor, cross-tenant denial + platform audit trail | W2 |
| F3 | **Dynamic RBAC, team & flags** | Permission catalog (`resource:action`), system roles Admin/Manager/Viewer, custom roles with granular permission toggles, invites (copyable link), member role change/removal with instant revocation (`tokenVersion`), last-admin guard, per-tenant feature flags, tenant audit log, permission-aware navigation + server-side route guards | W3 |
| F4 | **White-label theming** | Per-tenant branding (name, colors, logo URL, tagline, radius), public tenant-config fetched before first paint, CSS variables applied through `BrandingProvider`, auto-computed readable foreground + WCAG contrast checks, Branding Studio with live preview and AA/AAA badge | W2 |
| F5 | **Metered billing** | Per-request in-memory usage buffer flushed in bulk to hourly buckets, hourly cron sync with DB lease lock + retries/backoff, `BillingProvider` adapter (Mock default; Stripe Billing Meters behind env flag), raw-body signature-verified Stripe webhook (when configured), billing dashboard (plan, quota bar, 24h chart, sync table, simulated plan switch, Sync now) | W4 |

**Supporting module (not counted in the 5):** **Projects & Tasks** (mini-Jira workspace) so RBAC gates concrete resources: projects (key/name/description/status), tasks (per-project number, status board `todo → in_progress → in_review → done`, priority, assignee, labels, due date).

### 2.3 Explicitly out of scope (do not build without a spec edit)

- FleetGrid and StreamVault (other PDF projects).
- OAuth / SSO / SAML / social login; 2FA; password reset / change password; email verification.
- Transactional email (invites show a copyable link; no mailer).
- File uploads (logo is an `https://` URL or initials monogram tile; no S3/GridFS).
- Stripe Checkout / Billing Portal sessions, real charges, invoices, tax; live Stripe keys. Plan switching is a simulated admin action.
- Cross-tenant one-click workspace handoff / global session.
- i18n, mobile app, offline mode, realtime (WebSockets), notifications.
- Drag-and-drop Kanban library (status changes via menu/select; keyboard accessible).
- Platform super-admin UI (tenants are created via the public root portal or seed; no cross-tenant operator dashboard).
- Multi-region / horizontal scaling / Redis / BullMQ / microservices (single API process; cron lease table handles multi-replica safety).
- Audit-log export, saved filters, full-text search.
- OpenAPI/Swagger UI (a concise `docs/API.md` reference is written instead).
- Verified Docker/Caddy deployment (offered only as optional, unverified deployment artifacts in P7).

### 2.4 Personas & journeys

| Persona | Journey |
|---|---|
| Platform visitor (root portal `lvh.me:5173`) | Lands on TenantOS pitch → enters slug, workspace name, name, email, password, brand color → live slug availability → creates workspace → "Open workspace" link → branded login on their subdomain |
| Tenant Admin | Logs in on `northwind.lvh.me:5173` → sees full sidebar → creates project + tasks → invites `new@northwind.test` as custom "Billing Manager" → copies invite link → edits Branding Studio, sees preview + contrast badge → toggles feature flag → views Audit Log → opens Billing, sees usage and runs Sync now |
| Tenant Manager | Can create/update/delete projects & tasks, invite members; cannot manage roles, branding, flags, billing; sees 403 card when navigating directly to `/roles` |
| Tenant Viewer | Read-only: sees projects/tasks; no create/edit/delete buttons; no Team/Roles/Billing/Audit links; API returns 403 on mutation attempts |
| Invited user | Opens `/invite/<token>` on tenant subdomain → sets name + password → returns to login → lands in workspace with assigned role |
| Same email, two tenants | `demo@tenantos.test` is Admin in `northwind` and Viewer in `kestrel` — separate logins on each subdomain, separate roles, same password identity |

### 2.5 Functional requirements with acceptance criteria

**Tenant resolution & provisioning**
- AC1: `Host: northwind.lvh.me:5173` → `req.tenant.slug === 'northwind'`; apex `lvh.me` → root context; unknown subdomain → `404 TENANT_NOT_FOUND`; suspended → `403 TENANT_SUSPENDED`.
- AC2: Slug rules: 3–30 chars, `^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$`, no `--`, not in reserved list (`www, api, app, admin, root, mail, ftp, cdn, static, assets, status, docs, blog, help, support, billing, auth, login, signup, dashboard, localhost, lvh, test`).
- AC3: `POST /public/tenants` creates master tenant + tenant DB + 3 system roles + owner user/member, rolls back on failure; duplicate/reserved/invalid slug → 409/422 with specific code.
- AC4: Tenant identity is derived only from the `Host` header suffix-matched to `BASE_DOMAIN`; tenant ids in body/query/params are never trusted.

**Auth & sessions**
- AC5: Correct credentials on tenant host → `200` + `{ accessToken, user, tenant, permissions }` + `Set-Cookie: tenantos_rt=…; HttpOnly; SameSite=Lax; Path=/api/v1/auth` with **no `Domain` attribute** (`Secure` only in production).
- AC6: Wrong password, unknown email, or email without membership in this tenant → identical `401 INVALID_CREDENTIALS`.
- AC7: `POST /auth/refresh` rotates the refresh token; replay of an already-rotated token → `401` and the whole token family is revoked + `platformAuditLogs` event `refresh_token.reuse`.
- AC8: `POST /auth/logout` revokes the family and clears the cookie (idempotent).
- AC9: Changing a member's roles or status or removing them bumps `tokenVersion`; their existing access token immediately returns `401 SESSION_REVOKED`.
- AC10: Access token for Tenant A used on Tenant B host → `403 TENANT_MISMATCH`, no data, `platformAuditLogs` event `cross_tenant.access_attempt`.

**Isolation**
- AC11: Tenant A's connection pool entry and model bindings are keyed strictly by derived `dbName` (`tenantos_<slug>` with `-`→`_`); 50 interleaved concurrent requests across two tenants never cross-read.
- AC12: Valid Tenant B token requesting a Tenant A project id on Tenant B's host → `404 NOT_FOUND`.
- AC13: Pool cap default 20 connections, idle eviction after 10 min (only when no in-flight request), evicted connection closed, `/ready` reports pool stats.

**RBAC, team, flags**
- AC14: Catalog permissions: `project:read|create|update|delete`, `task:read|create|update|delete`, `member:read|invite|manage`, `role:read|manage`, `branding:read|manage`, `billing:read|manage`, `featureFlag:read|manage`, `auditLog:read`; wildcard `*:*` only for the system Admin role.
- AC15: Admin has `*:*`; Manager = read everything + project/task create/update/delete + `member:invite`, no billing/role/flag management; Viewer = `project:read`, `task:read`, `member:read`, `branding:read`.
- AC16: Custom roles accept only catalog permissions (assigning `*:*` → `422`); system roles are immutable (`409 SYSTEM_ROLE_IMMUTABLE`); deleting an assigned role → `409 ROLE_IN_USE`.
- AC17: Every protected route declares `authorize(permission)`; missing permission → `403 FORBIDDEN` with `details.required`.
- AC18: Removing/demoting/suspending the last active member holding `*:*` → `409 LAST_ADMIN_REQUIRED`.
- AC19: Invite token: 32 random bytes, SHA-256 stored in tenant DB, 7-day expiry, single use, tenant-bound; accept creates or attaches the global user + member with invited roles.
- AC20: Feature flags `tasks`, `auditLog`, `customBranding` (all default `true`): disabled flag → UI hides section and API returns `403 FEATURE_DISABLED`.
- AC21: Sensitive mutations (role/member/invite/branding/flag/plan changes) append a `tenant_audit_logs` row.

**Theming**
- AC22: `GET /public/tenant-config` returns `{ slug, name, branding }` only — never `dbName`, connection strings, or secrets.
- AC23: `BrandingProvider` resolves config before rendering app content, sets `--brand-primary`, `--brand-primary-hover`, `--brand-on-primary`, `--brand-accent`, `--brand-on-accent`, `--brand-secondary`, `--brand-radius` on `<html>`, plus `document.title` and favicon. No flash of unbranded content.
- AC24: Branding PATCH validates hex colors `/^#[0-9a-fA-F]{6}$/`, `logoUrl` = `https://…` or empty, radius 0–24, tagline ≤ 120 chars, name 1–60; invalid → `422`; requires `branding:manage` + `customBranding` flag.
- AC25: On-brand foreground is auto-chosen white `#FFFFFF` or ink `#0F172A` (whichever contrast ratio is higher); hover shade derived by darkening 8%; Branding Studio shows live contrast ratio + AA/AAA badge; `#FFD400` produces dark text automatically.
- AC26: Seeds satisfy AA: Northwind `#4338CA` / `#0EA5E9`, Kestrel `#047857` / `#D97706` both pass with white on-primary.

**Billing**
- AC27: Every authenticated request outside `/auth/*` increments an in-memory counter keyed `(tenantId, UTC hour start, read|write)`; flushing every 30 s (and on shutdown) `$inc`-upserts `usage_buckets`. Unauthenticated/failed-auth requests are not counted.
- AC28: `syncUsageOnce()` acquires `cron_locks` lease (5 min, skip if held), selects completed-hour buckets with status `pending`/`failed`, `attempts < 5`, backoff elapsed; provider call → `synced` + `externalId`; failure increments `attempts`, stores `lastError`, sets `nextAttemptAt` (5 m → 15 m → 60 m → 240 m → 720 m), marks `failed` at 5.
- AC29: Provider chosen by env: no `STRIPE_SECRET_KEY` → `MockBillingAdapter` (logs + `mock_<hash>` id); key present → `StripeBillingAdapter` (lazy customer create, `billing.meterEvents.create` with idempotent `identifier = tenantId:hourIso:group`). Re-running sync never double-reports.
- AC30: Cron `5 * * * *` UTC starts with server (disabled in tests); `POST /billing/sync` (requires `billing:manage`) and CLI `npm run billing:sync -w apps/api` run the same function; it may include the current hour (`includeCurrent`).
- AC31: `GET /billing/summary` (requires `billing:read`) returns plan, quota, billingStatus, provider, period usage, 24 h buckets, recent bucket rows; `POST /billing/plan` (requires `billing:manage`) sets `free|pro|enterprise` with quotas 50 000 / 500 000 / 5 000 000/month and writes audit.
- AC32: Webhook (only when `STRIPE_WEBHOOK_SECRET` set): raw body signature check, dedupe by `event.id`, updates tenant `billingStatus`/`plan`, invalid signature → `400`.

---

## 3. Step 2 — Stack lock & architecture (becomes `AGENTS.md`)

### 3.1 Exact stack

**Root:** Node 24 + npm workspaces, TypeScript 5 strict, ESLint + Prettier, Vitest, Playwright.

**`apps/api`** — Express 5 · Mongoose 8 (MongoDB driver) · Zod · `jsonwebtoken` (HS256) · `bcryptjs` (cost 12, pure JS for Windows reliability) · `cookie-parser` · `helmet` · `cors` · `express-rate-limit` · `pino` + `pino-http` · `node-cron` · `dotenv` · `stripe` (only used when enabled) · dev: `tsx`, `vitest`, `supertest`, `mongodb-memory-server`.

**`apps/web`** — React 19 + Vite + TypeScript · React Router 7 (library mode) · TanStack Query 5 · `styled-components` 6 · `react-hook-form` + `@hookform/resolvers` + shared Zod schemas · `lucide-react` · `@fontsource-variable/inter`, `@fontsource/jetbrains-mono` · custom SVG bar chart (no chart lib) · dev: `vitest`, `@testing-library/react`, `jsdom`.

**`packages/shared`** — permission catalog + labels, default role definitions, feature flag catalog, plan/quota constants, slug/validators, API DTO Zod schemas, error codes, shared TS types (no runtime Node deps).

**`e2e`** — Playwright Chromium + `@axe-core/playwright`.

**Banned (do not add without approval):** Next.js/Remix, Prisma/TypeORM/SQL, Tailwind (styled-components is the chosen system), MUI/AntD/Chakra/Bootstrap, Redux/MobX, Passport/NextAuth, Chart.js/Recharts, drag-and-drop kits, any native-addon dependency, any second validation/auth/logging library, committed secrets.

### 3.2 Repo layout

```text
tenantos/                       # repo root = current working folder
├─ PROJECT.pdf                  # untouched source brief
├─ spec.md  AGENTS.md  DESIGN.md  plan.md  README.md
├─ package.json                 # npm workspaces: apps/*, packages/*, e2e
├─ tsconfig.base.json  .gitignore  .env.example
├─ apps/
│  ├─ api/
│  │  ├─ package.json  tsconfig.json  vitest.config.ts
│  │  └─ src/
│  │     ├─ server.ts           # boot, cron start, graceful shutdown (flush usage, drain pool)
│  │     ├─ app.ts              # express pipeline factory (testable)
│  │     ├─ config/env.ts       # Zod-validated env
│  │     ├─ lib/                # logger, errors (AppError), asyncHandler, audit, tokens, password
│  │     ├─ db/
│  │     │  ├─ master.ts        # master connection
│  │     │  ├─ tenantPool.ts    # LRU pool: getTenantConnection, evictIdle, drainAll, stats
│  │     │  ├─ masterModels.ts  # Tenant, User, RefreshToken, UsageBucket, CronLock, ...
│  │     │  └─ tenantModels.ts  # createTenantModels(conn) factory
│  │     ├─ middleware/         # requestId, tenantContext, authenticate, requireRoot, requireTenant,
│  │     │                      # requireFlag, authorize, validate, usageMeter, rateLimit, errorHandler
│  │     ├─ modules/            # tenants, auth, branding, rbac(roles), members, invites,
│  │     │                      # featureFlags, projects, tasks, billing, audit, health
│  │     ├─ billing/            # provider.ts, mockProvider.ts, stripeProvider.ts, sync.ts, usageBuffer.ts
│  │     ├─ jobs/usageSyncCron.ts
│  │     ├─ scripts/            # seed.ts, sync-usage.ts
│  │     └─ tests/              # helpers/ (memory server, provisionTenant, loginAs) + integration/
│  └─ web/
│     ├─ package.json  tsconfig.json  vite.config.ts  index.html
│     └─ src/
│        ├─ main.tsx  App.tsx
│        ├─ lib/                # host.ts, apiClient.ts, color.ts, queryClient.ts
│        ├─ context/            # BrandingProvider, AuthProvider, ToastProvider
│        ├─ styles/             # tokens.ts, GlobalStyle.ts
│        ├─ components/         # ui/ (Button, Input, Modal, Drawer, Table, Badge, Switch, Toast, EmptyState, Skeleton),
│        │                      # layout/ (AppShell, Sidebar, Topbar), guards/ (RequireAuth, RequirePermission, FeatureGate)
│        └─ pages/              # root/ (Landing, CreateWorkspace), auth/ (Login, AcceptInvite),
│                               # dashboard/, projects/, team/, roles/, flags/, branding/, billing/, audit/, errors/
├─ e2e/  playwright.config.ts  tests/*.spec.ts
├─ scripts/verify-isolation.ts  # PDF mid-project security-audit proof CLI
└─ infra/                       # optional only (P7): Caddyfile, Dockerfiles — unverified
```

**AGENTS.md conventions (to be written in Build mode):**
- Tenant data is touched **only** through `req.tenantModels` (bound to the request's tenant connection). Controllers/services never import master models for tenant data, and never call `mongoose.model()` for tenant schemas.
- Tenant identity comes **only** from `tenantContext` (Host) and is cross-checked against the JWT by `authenticate`. Never read tenant id/dbName from body, query, params, headers.
- Every protected route declares `authenticate → [requireFlag] → authorize(permission) → validate(schema) → controller` in that order. No permission checks inside controllers.
- Every controller input goes through a shared Zod schema (`.strict()`); all ids validated as 24-hex ObjectIds; list `limit` capped at 100.
- Responses: single `{ data }`, list `{ data, meta }`, error `{ error: { code, message, requestId, details? } }`. Throw `AppError`; never `res.status().json({ error })` ad hoc.
- No secrets/tokens/passwords in logs or responses; pino redacts `authorization`, `cookie`, `set-cookie`, `password`.
- Frontend: all colors/spacing/type from tokens or CSS variables; no raw hex in components (except token files); server state via TanStack Query; no tokens in `localStorage`/`sessionStorage`.
- Every behavior change lands with its test in the same phase; conventional commits after each green phase (`feat: …`, `test: …`, `chore: …`).
- File naming: `camelCase.ts` for modules, `PascalCase.tsx` for components, `kebab-case.spec.ts` tests.

### 3.3 System architecture

```text
 Browser (acme.lvh.me:5173 or apex lvh.me:5173)
    │  same-origin fetch /api/v1/* (cookies host-only per subdomain)
    ▼
 Vite dev server (:5173)  ── /api proxy (changeOrigin:false, keeps Host) ──►  Express API (:4000)
   allowedHosts: .lvh.me, lvh.me                                                │
                                                                                │ 1 requestId → pino → helmet → cors
                                                                                │ 2 raw webhook route (when Stripe)
                                                                                │ 3 json(limit) + cookies
                                                                                │ 4 tenantContext: Host → slug → cache/master → req.tenant
                                                                                │ 5 on tenant routes: attach pool connection + models
                                                                                │ 6 rate limit → authenticate → requireFlag → authorize
                                                                                │ 7 validate(Zod) → controller (uses req.tenantModels)
                                                                                │ 8 usageMeter (after auth, non-/auth) → in-memory buffer
                                                                                │ 9 errorHandler → normalized envelope
                                                                                ▼
                     MongoDB Atlas M0 (one URI)
                     ├─ tenantos_master      tenants, users, refresh_tokens, usage_buckets,
                     │                       cron_locks, billing_webhook_events, platform_audit_logs
                     └─ tenantos_<slug>      members, roles, invites, projects, tasks, tenant_audit_logs
                                             (one DB per tenant; separate conn per DB via LRU pool)

 Background (in API process): usage buffer flush every 30s → node-cron HH:05 UTC sync → BillingProvider
                               (Mock default | Stripe Billing Meters when STRIPE_SECRET_KEY is set)
```

### 3.4 Request-resolution rules

- Hostname = `host` header minus port, lowercased, trailing dot stripped.
- `hostname === BASE_DOMAIN` or `www.` prefix → **root context** (`req.tenant` undefined).
- `hostname` ends with `.${BASE_DOMAIN}` → single-label prefix must match slug regex → lookup tenant. Multi-level labels (`a.b.lvh.me`) → 404.
- Anything else → 404 `TENANT_NOT_FOUND` (no leak of valid hosts).
- Tenant cache: `Map<slug, { tenant, expiresAt }>` TTL 60 s; invalidated on branding/flags/plan/status updates.
- `requireRoot` on `/public/tenants*`; `requireTenant` on everything else except `/health`, `/ready`, `/webhooks/stripe`.
- Test/e2e requests simply set the `Host` header (`Host: acme.lvh.me`). There is **no** `X-Tenant-Slug` bypass in any environment.

### 3.5 Data model

**Master DB — `tenantos_master`**

| Collection | Fields | Indexes |
|---|---|---|
| `tenants` | `_id`, `slug`, `name`, `dbName`, `billingEmail`, `status` (`provisioning\|active\|suspended`), `branding { primaryColor, secondaryColor, accentColor, logoUrl, tagline, borderRadius }`, `featureFlags { tasks, auditLog, customBranding }`, `plan` (`free\|pro\|enterprise`), `monthlyApiQuota`, `billingStatus` (`trialing\|active\|past_due\|canceled`), `stripeCustomerId?`, `createdAt`, `updatedAt` | `{slug:1}` unique, `{dbName:1}` unique, `{status:1}` |
| `users` | `_id`, `email` (lowercased), `name`, `passwordHash`, `createdAt`, `updatedAt` | `{email:1}` unique |
| `refreshTokens` | `_id`, `tokenHash`, `userId`, `tenantId`, `familyId`, `expiresAt`, `revokedAt?`, `replacedByTokenHash?`, `ip?`, `userAgent?`, `createdAt` | `{tokenHash:1}` unique, `{familyId:1}`, `{expiresAt:1}` TTL(0) |
| `usageBuckets` | `_id`, `tenantId`, `hourStart` (UTC hour), `group` (`read\|write`), `count`, `syncStatus` (`pending\|synced\|failed`), `provider?` (`mock\|stripe`), `externalId?`, `attempts`, `nextAttemptAt?`, `lastError?`, `syncedAt?` | `{tenantId:1,hourStart:1,group:1}` unique; `{syncStatus:1,hourStart:1}` |
| `cronLocks` | `_id` (job name `usage-sync`), `lockedUntil`, `owner` | `_id` |
| `billingWebhookEvents` | `_id`, `eventId`, `type`, `processedAt` | `{eventId:1}` unique |
| `platformAuditLogs` | `_id`, `tenantId?`, `tenantSlug?`, `actorUserId?`, `event` (`tenant.provisioned`, `cross_tenant.access_attempt`, `refresh_token.reuse`), `severity`, `ip?`, `userAgent?`, `meta`, `createdAt` | `{createdAt:-1}`, `{event:1,createdAt:-1}` |

**Tenant DB — `tenantos_<slug>` (slug `-` replaced by `_`; dbName regex `/^tenantos_[a-z0-9_]{3,40}$/`)**

| Collection | Fields | Indexes |
|---|---|---|
| `members` | `_id`, `userId`, `email`, `name`, `roleIds [ObjectId]`, `status` (`active\|suspended`), `tokenVersion` (default 1), `invitedByMemberId?`, `lastLoginAt?`, `joinedAt`, `updatedAt` | `{userId:1}` unique, `{email:1}` |
| `roles` | `_id`, `key` (unique per tenant), `name`, `description`, `permissions [String]`, `isSystem`, `createdAt`, `updatedAt` | `{key:1}` unique |
| `invites` | `_id`, `email`, `roleIds [ObjectId]`, `tokenHash`, `invitedByMemberId`, `expiresAt`, `acceptedAt?`, `acceptedByUserId?`, `createdAt` | `{tokenHash:1}` unique, `{email:1}`, `{expiresAt:1}` TTL(0) |
| `projects` | `_id`, `key` (2–6 uppercase alnum), `name`, `description`, `status` (`active\|archived`), `taskSeq` (int, default 0), `createdByMemberId`, `createdAt`, `updatedAt` | `{key:1}` unique, `{status:1,updatedAt:-1}` |
| `tasks` | `_id`, `projectId`, `number`, `title`, `description`, `status` (`todo\|in_progress\|in_review\|done`), `priority` (`low\|medium\|high\|urgent`), `assigneeMemberId?`, `reporterMemberId`, `labels [String]`, `dueDate?`, `createdAt`, `updatedAt` | `{projectId:1,number:1}` unique, `{projectId:1,status:1}`, `{assigneeMemberId:1}` |
| `tenantAuditLogs` | `_id`, `actorMemberId?`, `actorEmail?`, `action`, `entityType`, `entityId?`, `summary`, `createdAt` | `{createdAt:-1}`, `{action:1,createdAt:-1}` |

**Connection pool (`tenantPool.ts`) contract**
```ts
interface PoolEntry { dbName: string; conn: Connection; models: TenantModels; lastUsedAt: number; inFlight: number; closing: boolean }
// getTenantConnection(dbName): reuse live entry or mongoose.createConnection(MONGODB_URI, { dbName, maxPoolSize: 5, minPoolSize: 0, serverSelectionTimeoutMS: 5000 })
// Lease pattern: withTenantDb(dbName, fn) increments inFlight, runs fn(models), decrements in finally
// evictIdle(): close entries where inFlight === 0 && now - lastUsedAt > TENANT_IDLE_TTL_MS (default 10 min); never evict when len <= 0
// Cap: MAX_TENANT_CONNECTIONS (default 20); if at cap, evict oldest idle first; if none idle, open temporarily and close after use (never block requests)
// drainAll(): close every connection on shutdown
// dbName is always derived: tenantDbName(slug) = 'tenantos_' + slug.replace(/-/g, '_') — never taken from client input
```

### 3.6 Auth & session design

- **Global identity** (`users` in master) + **per-tenant membership** (`members` in tenant DB). Same email + password works in every workspace it belongs to; roles/status are per workspace.
- **Access JWT (HS256, 15 min):** `{ sub: userId, tid: tenantId, tslug, tv: member.tokenVersion, iss: 'tenantos', aud: 'tenantos-api', iat, exp }`. Kept in React memory only.
- **Refresh token:** 32 random bytes base64url, opaque; SHA-256 hash stored in master `refreshTokens` with `familyId`. Cookie `tenantos_rt` flags: `httpOnly: true`, `sameSite: 'lax'`, `path: '/api/v1/auth'`, `secure: NODE_ENV === 'production'`, **no `domain`** (host-only → never sent across subdomains).
- **`authenticate`:** verify signature/iss/aud/exp → compare `tid`/`tslug` with `req.tenant` → mismatch: write `platformAuditLogs` `cross_tenant.access_attempt`, `403 TENANT_MISMATCH` → load member by `userId` in tenant DB → missing: `401` → `status !== 'active'`: `401 SESSION_REVOKED` → `tv !== tokenVersion`: `401 SESSION_REVOKED` → load roles, expand permissions (`*:*` for admin) → attach `req.auth = { userId, member, permissions }`.
- **Refresh rotation:** lookup by hash → missing/expired: `401`; `revokedAt` set (reuse): revoke whole family + audit `refresh_token.reuse` → `401`; tenant mismatch → audit + `403 TENANT_MISMATCH`; member inactive → `401`; otherwise mark old revoked + `replacedByTokenHash`, create new token in same family, re-read member, issue fresh access JWT + cookie.
- **Revocation:** changing roles/status/removing member bumps `member.tokenVersion` → all outstanding access tokens fail on next request; refresh also rejected because member is gone/inactive.
- **Login timing:** if user not found, compare against a fixed dummy bcrypt hash before returning the same `401 INVALID_CREDENTIALS`.

### 3.7 RBAC engine

- Permission string = `<resource>:<action>`. Matcher (`hasPermission(granted, required)`): exact match OR `granted === '*:*'` OR `granted === '<resource>:*'`.
- System roles seeded per tenant:

| Permission | Admin | Manager | Viewer |
|---|:---:|:---:|:---:|
| `project:read` | ✅ | ✅ | ✅ |
| `project:create` / `project:update` / `project:delete` | ✅ | ✅ | ❌ |
| `task:read` | ✅ | ✅ | ✅ |
| `task:create` / `task:update` / `task:delete` | ✅ | ✅ | ❌ |
| `member:read` | ✅ | ✅ | ✅ |
| `member:invite` | ✅ | ✅ | ❌ |
| `member:manage` | ✅ | ❌ | ❌ |
| `role:read` | ✅ | ✅ | ❌ |
| `role:manage` | ✅ | ❌ | ❌ |
| `branding:read` | ✅ | ✅ | ✅ |
| `branding:manage` | ✅ | ❌ | ❌ |
| `billing:read` / `billing:manage` | ✅ | ❌ | ❌ |
| `featureFlag:read` | ✅ | ✅ | ❌ |
| `featureFlag:manage` | ✅ | ❌ | ❌ |
| `auditLog:read` | ✅ | ❌ | ❌ |

- Admin = `['*:*']`; Manager/Viewer get the explicit catalog permissions above. System roles are immutable (`isSystem`). Custom roles: any non-empty subset of catalog permissions; keys generated kebab-case; assignable to members.
- Guards: custom role cannot contain `*:*` (422); role in use cannot be deleted (409); last active member holding `*:*` cannot be demoted/suspended/removed (409).
- Frontend `useCan(permission)` / `<PermissionGate>` / `<RequirePermission>` mirror the same shared matcher for UX only; every route re-checks server-side.
- Feature flags (`tasks`, `auditLog`, `customBranding`) are checked by `requireFlag` on their route groups and returned in `/auth/me` for `FeatureGate` navigation hiding.

### 3.8 Branding & theme contract

- `GET /public/tenant-config` (tenant host) → `{ slug, name, branding }`; loaded by `BrandingProvider` before rendering routes (neutral loading skeleton, no wrong-brand flash).
- CSS variables set on `document.documentElement`: `--brand-primary`, `--brand-primary-hover` (darken 8%), `--brand-primary-active` (darken 14%), `--brand-on-primary` (auto white/ink), `--brand-state` (derived state color safe on primary? keep hover/active only), `--brand-accent`, `--brand-on-accent`, `--brand-secondary`, `--brand-radius` (`borderRadius` clamped 0–24).
- Fixed platform tokens never tenant-overridable: neutrals, typography, spacing, semantic success/warning/danger, shadows, focus ring thickness.
- Logo: `https://` image URL with graceful fallback to a monogram tile (initials, brand-colored) on load error; empty → monogram only.
- `color.ts` utilities: `normalizeHex`, `relativeLuminance`, `contrastRatio`, `pickOnColor`, `darken`, `mixHex`. Branding Studio shows ratio between primary and chosen on-color (badge AA ≥ 4.5, AAA ≥ 7, below → warning).

---

## 4. API contract (`/api/v1`)

Base prefix `/api/v1`. JSON only. Auth header `Authorization: Bearer <accessToken>`.

**Envelopes**
- Single: `{ "data": { ... } }`
- List: `{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }`
- Error: `{ "error": { "code": "FORBIDDEN", "message": "You do not have permission to do that.", "requestId": "…", "details": [] } }`

**Error codes:** `VALIDATION_ERROR` (422), `UNAUTHENTICATED` (401), `INVALID_CREDENTIALS` (401), `TENANT_MISMATCH` (403), `SESSION_REVOKED` (401), `FORBIDDEN` (403), `FEATURE_DISABLED` (403), `TENANT_NOT_FOUND` (404), `TENANT_SUSPENDED` (403), `SLUG_INVALID` (422), `SLUG_RESERVED` (409), `SLUG_TAKEN` (409), `EMAIL_IN_USE` (409), `ALREADY_MEMBER` (409), `INVITE_PENDING` (409), `INVITE_INVALID` (400), `LAST_ADMIN_REQUIRED` (409), `ROLE_IN_USE` (409), `SYSTEM_ROLE_IMMUTABLE` (409), `WILDCARD_NOT_ALLOWED` (422), `NOT_FOUND` (404), `CONFLICT` (409), `RATE_LIMITED` (429), `WEBHOOK_DISABLED` (503), `INTERNAL_ERROR` (500).

**Middleware chain per route group:** `requestId → pino → helmet → cors → [raw webhook] → json(100kb) → cookies → tenantContext → rateLimit → route guards`.

| Group | Method & path | Host | Guard | Notes |
|---|---|---|---|---|
| Health | `GET /health` | any | public | `{ ok: true, uptime }` |
| Health | `GET /ready` | any | public | master ping + pool stats |
| Root | `GET /public/tenants/check-slug?slug=` | apex only | public | `{ available, reason? }` |
| Root | `POST /public/tenants` | apex only | public, rate-limited 10/hr/IP | body `{ slug, name, ownerName, ownerEmail, ownerPassword, primaryColor? }` → provisions → `201 { slug, url }` |
| Public | `GET /public/tenant-config` | tenant | public | `{ slug, name, branding }` |
| Auth | `POST /auth/login` | tenant | rate-limited 10/min/IP | `{ email, password }` → `{ accessToken, user, tenant, permissions }` + refresh cookie |
| Auth | `POST /auth/refresh` | tenant | cookie | rotates token, returns new `accessToken` |
| Auth | `POST /auth/logout` | tenant | cookie | revoke family, clear cookie, `204` |
| Auth | `GET /auth/me` | tenant | authenticate | `{ user, tenant: { slug, name }, member: { id, status }, roles, permissions, featureFlags }` |
| Auth | `POST /auth/accept-invite` | tenant | public | `{ token, name?, password }` → attaches/creates user + member, marks invite accepted |
| Branding | `GET /branding` | tenant | `branding:read` | current branding (authed copy) |
| Branding | `PATCH /branding` | tenant | `requireFlag('customBranding')`, `branding:manage` | partial `{ name?, tagline?, primaryColor?, secondaryColor?, accentColor?, logoUrl?, borderRadius? }`; validates; invalidates cache; audit |
| Roles | `GET /permissions` | tenant | `role:read` | static catalog grouped by resource with labels |
| Roles | `GET /roles` | tenant | `role:read` | roles + member counts |
| Roles | `POST /roles` | tenant | `role:manage` | `{ name, description?, permissions[] }` |
| Roles | `PATCH /roles/:id` | tenant | `role:manage` | update custom role name/desc/permissions |
| Roles | `DELETE /roles/:id` | tenant | `role:manage` | custom only; 409 if assigned |
| Members | `GET /members` | tenant | `member:read` | list active/suspended members with roles |
| Members | `PATCH /members/:id` | tenant | `member:manage` | `{ roleIds?, status? }`; last-admin guard; bumps tokenVersion; audit |
| Members | `DELETE /members/:id` | tenant | `member:manage` | last-admin guard; bumps/removes; audit |
| Invites | `GET /invites` | tenant | `member:read` | pending invites (no token) |
| Invites | `POST /invites` | tenant | `member:invite` | `{ email, roleIds[] }` → `{ inviteId, token, expiresAt }` (token shown once, client builds link) |
| Invites | `DELETE /invites/:id` | tenant | `member:invite` | revoke pending invite; audit |
| Flags | `GET /feature-flags` | tenant | `featureFlag:read` | `{ tasks, auditLog, customBranding }` with labels |
| Flags | `PATCH /feature-flags` | tenant | `featureFlag:manage` | partial boolean update; audit |
| Projects | `GET /projects` | tenant | `project:read` | `?status=&q=&page=&limit=` |
| Projects | `POST /projects` | tenant | `project:create` | `{ key, name, description? }` |
| Projects | `GET /projects/:id` | tenant | `project:read` | single project |
| Projects | `PATCH /projects/:id` | tenant | `project:update` | `{ name?, description?, status? }` |
| Projects | `DELETE /projects/:id` | tenant | `project:delete` | cascades its tasks; audit |
| Tasks | `GET /projects/:id/tasks` | tenant | `requireFlag('tasks')`, `task:read` | `?status=&priority=&assignee=&page=&limit=` |
| Tasks | `POST /projects/:id/tasks` | tenant | `requireFlag('tasks')`, `task:create` | `{ title, description?, status?, priority?, assigneeMemberId?, dueDate?, labels? }` |
| Tasks | `GET /tasks/:id` | tenant | `requireFlag('tasks')`, `task:read` | single task |
| Tasks | `PATCH /tasks/:id` | tenant | `requireFlag('tasks')`, `task:update` | partial update incl. `status` moves |
| Tasks | `DELETE /tasks/:id` | tenant | `requireFlag('tasks')`, `task:delete` | delete task |
| Billing | `GET /billing/summary` | tenant | `billing:read` | `{ plan, billingStatus, quota, usedThisPeriod, provider, monthStart, buckets24h[], recentBuckets[] }` |
| Billing | `POST /billing/plan` | tenant | `billing:manage` | `{ plan: 'free'\|'pro'\|'enterprise' }` → updates plan + quota; audit |
| Billing | `POST /billing/sync` | tenant | `billing:manage` | runs `syncUsageOnce({ includeCurrent: true })`; returns `{ synced, failed, skipped }` |
| Audit | `GET /audit-logs` | tenant | `requireFlag('auditLog')`, `auditLog:read` | `?action=&page=&limit=` newest first |
| Webhook | `POST /webhooks/stripe` | any | signature when configured | raw body; dedupe `event.id`; updates tenant billing fields |

**Validation details**
- Emails lowercased + trimmed; password min 8, max 72 (bcrypt limit).
- Pagination: `page ≥ 1`, `1 ≤ limit ≤ 100` (default 20).
- Project `key`: `^[A-Z][A-Z0-9]{1,5}$` (stored uppercase, unique per tenant).
- Task `title` 1–140, description ≤ 5 000, labels ≤ 10 items each ≤ 24 chars, `dueDate` ISO date.
- Role `name` 2–40, permissions array min 1, deduped; `roleIds` must reference existing roles in this tenant; task `assigneeMemberId` must be an active member of this tenant.
- IDs: `^[0-9a-f]{24}$` else 422 `VALIDATION_ERROR`.

---

## 5. Step 3 — Threat model (STRIDE) & isolation design

| ID | STRIDE | Attack / failure | Control | Verified by |
|---|---|---|---|---|
| T1 | Spoofing | Forged `Host` / `X-Tenant-Slug` targeting another tenant | Host suffix must equal `BASE_DOMAIN`; single-label slug regex; header fallback does not exist in any env; tenant ids never read from payload | resolver unit tests; probe P4 ignores `X-Tenant-Slug` |
| T2 | Tampering | Tenant A JWT replayed on Tenant B host | `authenticate` asserts `jwt.tid === req.tenant._id` and `jwt.tslug === req.tenant.slug`; logs `cross_tenant.access_attempt`; `403 TENANT_MISMATCH` | `isolation.test.ts`; `audit:isolation` probe P1 |
| T3 | Info disclosure | Pool bleed — request for A served with B's models/connection | `dbName` derived only from resolved tenant; per-connection models via `createTenantModels(conn)`; never global `mongoose.model` for tenant schemas; `withTenantDb` lease | interleaved concurrency integration test; probe P2/P3 |
| T4 | Spoofing | Refresh cookie from A replayed on B host | Cookie has no `Domain` (host-only), `Path=/api/v1/auth`, HttpOnly, SameSite=Lax; `refresh` compares stored `tenantId` to host tenant → mismatch audit + `403` | supertest `set-cookie` assertions; probe P5; E2E cookie-jar check |
| T5 | Elevation | Viewer/Manager calls mutating endpoint directly | `authorize(permission)` on every protected route (server-side source of truth); UI hiding is UX only | table-driven RBAC matrix integration tests |
| T6 | Elevation | Privilege escalation through role editing | Custom roles limited to catalog (no `*:*`); system roles immutable; last-`*:*` member guard; roleIds validated | roles/users integration tests |
| T7 | Info disclosure | Access token stolen from storage / logs / responses | Access token in memory only (never localStorage); pino redacts `authorization`, `cookie`; public config omits `dbName`/secrets; generic errors in production | code review; grep test; public-config test |
| T8 | Tampering | XSS / CSS injection via branding or user text | React escaping (no `dangerouslySetInnerHTML`); hex regex + https-only logo + length caps; CSS vars set only from validated values; CSP added in prod | validation unit tests; XSS-input E2E renders inert |
| T9 | Tampering | NoSQL operator injection / mass assignment | Zod `.strict()` on all inputs; `mongoose.set('sanitizeFilter', true)`; explicit field allowlists in updates | validation integration tests |
| T10 | Spoofing | Brute-force login / invite token guessing / token theft | Login rate limit 10/min/IP + generic error + dummy-hash timing; invite tokens 32 random bytes hashed, 7 d TTL, single-use, tenant-bound | rate-limit test; invite tests |
| T11 | Repudiation | Admin denies role/branding/billing changes | Append-only tenant audit rows for sensitive mutations; platform audit for cross-tenant attempts and refresh reuse | audit integration tests |
| T12 | DoS | Connection exhaustion, oversized bodies, unbounded lists | Pool cap 20 / per-tenant `maxPoolSize: 5` / idle eviction; rate limits (auth 10/min, provisioning 10/hr, general 300/min/tenant); json 100 kb; `limit ≤ 100` | pool cap + eviction test |
| T13 | Spoofing | Fake Stripe webhooks | Route mounted with `express.raw` before JSON; `stripe.webhooks.constructEvent`; invalid signature → `400`; dedupe `event.id`; disabled unless secret set | webhook signature tests |
| T14 | Abuse | Provisioning spam / slug squatting / half-created tenants | Rate limit; reserved list + regex + unique index; compensating rollback deletes tenant record + drops tenant DB on any failure | provisioning tests incl. forced failure |
| T15 | Supply chain | Leaked secrets / vulnerable deps | `.env` gitignored, `.env.example` only; lockfile committed; `npm audit --omit=dev --audit-level=high` in CI | CI; pre-commit review |

### 5.1 Cross-tenant probes (PDF mid-project security audit)

`scripts/verify-isolation.ts` (`npm run audit:isolation`, target `API_URL=http://127.0.0.1:4000`, sets `Host` headers) — exits non-zero on any FAIL:

| Probe | Request | Expected |
|---|---|---|
| P1 | Login `admin@northwind.test` on `northwind.lvh.me` → token A → `GET /projects` with `Host: kestrel.lvh.me`, `Bearer tokenA` | `403 TENANT_MISMATCH` |
| P2 | Login `admin@kestrel.test` on `kestrel.lvh.me` → token B; take northwind project id → `GET /projects/<northwindId>` on `kestrel.lvh.me`, `Bearer tokenB` | `404 NOT_FOUND` |
| P3 | `GET /projects` on `northwind.lvh.me`, `Bearer tokenA`, `X-Tenant-Slug: kestrel` | `200`, every `key` belongs to northwind only |
| P4 | `POST /auth/refresh` on `kestrel.lvh.me` with northwind's `tenantos_rt` cookie | `401` or `403` (no new token, no kestrel access) |
| P5 | Platform audit check (integration test): `cross_tenant.access_attempt` exists after P1; `usage_buckets` for northwind and kestrel are in separate DBs | PASS |

Each probe also exists as a Vitest integration test (`tests/integration/isolation.test.ts`) so CI proves it without a running server.

---

## 6. Step 4 — UI / UX direction (becomes `DESIGN.md`)

**Concept:** *quiet operator console around loud tenant brands.* The platform chrome (surfaces, type, spacing) is calm, precise, paper-and-graphite neutral; the tenant's brand color appears only where it carries meaning — primary buttons, active navigation, focus rings, monogram — so an arbitrary tenant palette (yellow, crimson) never makes the workspace unreadable. No gradients, no glassmorphism, no emoji icons, no oversized hero typography inside the app.

**Modes**
- *Persuade* — root portal landing + create-workspace wizard, tenant login, invite accept: slightly larger type, a short explanation of what TenantOS does, one clear action.
- *Operate* — dashboard, projects, tasks, team, roles, flags, branding, billing, audit: dense-but-breathable tables, quiet cards, clear status badges.

**Core tokens** (`apps/web/src/styles/tokens.ts`, exposed as CSS vars)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F5F6F4` | App canvas (warm paper) |
| `--surface` | `#FFFFFF` | Cards, tables, modals |
| `--surface-muted` | `#EEF0EC` | Table headers, hover rows, skeletons |
| `--border` | `#DDE1DC` | 1px dividers (hierarchy comes from borders, not shadows) |
| `--border-strong` | `#C6CBC5` | Inputs, focus containers |
| `--text` | `#12161C` | Primary text |
| `--text-muted` | `#5A6472` | Secondary text, labels |
| `--text-subtle` | `#8A93A0` | Placeholders, hints |
| `--sidebar-bg` | `#101418` | App sidebar |
| `--sidebar-text` | `#C8CED8` | Sidebar items; active = `--brand-primary` bar + white text |
| `--success` / `--success-bg` | `#16794A` / `#E7F5EE` | Synced, active |
| `--warning` / `--warning-bg` | `#9A5B00` / `#FFF4DF` | Pending, quota ≥ 80% |
| `--danger` / `--danger-bg` | `#B42318` / `#FDECEA` | Failed, destructive, errors |
| `--info` / `--info-bg` | `#1D5BBF` / `#E8F1FD` | Neutral info badges |
| `--brand-primary` (default `#2D4ED8`) + derived `-hover`, `-active`, `--brand-on-primary` | tenant-overridden | Primary buttons, active nav, links, focus ring |
| `--brand-accent` (default `#0E8F7E`), `--brand-on-accent` | tenant-overridden | Badges, highlights, chart bars |
| `--brand-secondary` (default `#1B2430`) | tenant-overridden | Monogram tile, secondary marks |
| `--brand-radius` (default `10px`, clamp 0–24) | tenant-overridden | Buttons/inputs/cards radius |

**Type & spacing**
- UI font `Inter Variable`; mono `JetBrains Mono` for keys, ids, token snippets, tabular usage numbers (`font-variant-numeric: tabular-nums`).
- Sizes: 12 caption, 13 table/label, 14 body, 16 body-lg, 20 section, 24 page title, 34 landing display. Weights 400/500/600/700.
- Spacing scale 4/8/12/16/20/24/32/40/48/64. Content max-width 1160px; sidebar 240px; topbar 56px; page padding 24 (32 ≥ 1200px).
- Radii: 6 small, 10 controls (tenant), 14 cards, 999 pills. Shadows: `0 1px 2px rgba(16,24,40,.06), 0 1px 3px rgba(16,24,40,.08)` cards; larger for modals.
- Focus: `outline: 2px solid var(--brand-primary); outline-offset: 2px` (never removed). Motion: 140–180 ms ease-out for hover/menus/modals; all disabled under `prefers-reduced-motion`.
- Monogram tile: first letters of workspace name (max 2) in `--brand-secondary`/`--brand-on-secondary` (contrast-picked).

**Screen map & required elements**

| Route | Guard | Key elements |
|---|---|---|
| `lvh.me/` (root) | public | Pitch headline, 3-point "how it works", CTA to create workspace, link to seeded demo hint (dev only) |
| root → Create workspace | public | Form: slug with debounced live availability (`available` / `taken` / `reserved` / `invalid` → URL preview `slug.lvh.me:5173`), workspace name, brand color presets + picker, owner name/email/password → success card with "Open workspace" link + copy |
| `/:slug.lvh.me/login` | public (redirect if authed) | Branded login card: monogram/logo, workspace name + tagline, email, password, submit, inline error; uses tenant brand vars |
| `/invite/:token` | public | "You've been invited to {workspace}" card; name (new users only), password; submit → success → "Continue to sign in" |
| `/` | auth | Greeting, KPI cards (projects total, active; members total when `member:read`; plan + usage when `billing:read`), recent projects table, starter checklist when empty (permission-aware) |
| `/projects` | `project:read` | Header + New project (`project:create`), search, status filter, table (key badge, name, desc, status, updated), pagination; empty state; create/edit modal (key auto-suggested, uppercase), archive/delete menu behind perms |
| `/projects/:id` | `project:read` | Back link, project header (key, name, status, edit/archive/delete by perm), view toggle Board/List (+ tasks flag), task filters (status, priority, assignee), New task (`task:create`), board columns `Todo / In progress / In review / Done`, task card (key-number, title, priority pill, assignee initials, due date), status move menu (`task:update`), task detail drawer (edit fields, delete by perm) |
| `/team` | `member:read` | Members table (name/email, role badges, status, joined, actions by `member:manage`: change roles modal, suspend/activate, remove with confirm), pending invites table (email, roles, expires, revoke), Invite member modal (`member:invite`: email + role checkboxes → success view with invite link + Copy button) |
| `/roles` | `role:read` | Role cards/list (system badge; member count), permission matrix editor for selected role (rows grouped by resource; checkboxes for `role:manage`; system roles read-only), New custom role, edit/delete (custom only; delete disabled/409 explained when in use) |
| `/feature-flags` | `featureFlag:read` | 3 flag rows with Switch (disabled without `featureFlag:manage`), description of what each gates |
| `/branding` | `branding:read` | Left form: workspace name, tagline, color fields (hex input + native color picker + preset swatches), logo URL, radius select; right live preview panel: mini sidebar + button + login card + monogram; contrast badges update live; Save (`branding:manage` + flag) / Reset; when flag off, form read-only with note |
| `/billing` | `billing:read` | Plan card (plan name, billingStatus badge, provider chip `Mock`/`Stripe`), quota progress bar (`used / quota`, % + overage note at >100%, warning tone at ≥80%), last-24h usage bar chart (SVG, `read` vs `write` stacked, hover title), Sync now (`billing:manage`), plan switch select (`billing:manage`, labelled "Simulated — no charge"), sync table (hour, group, count, status badge, provider, externalId, syncedAt) |
| `/audit` | `auditLog:read` + flag | Filter by action group, table/timeline (time, actor, action badge, summary), pagination |
| `/access-denied` | — | 403 card: "You don't have access to this page" + required permission hint + Back to dashboard |
| `*` / workspace missing | — | 404 card; branded-neutral "Workspace not found" for unknown slugs |

**Required UI states for every list/page:** loading skeleton; empty (illustration-free text + single CTA when permitted); error card with Retry; toast success/failure; disabled/hidden actions by permission; 422 field errors mapped from `details`.

**Accessibility & responsiveness**
- WCAG 2.2 AA: computed on-brand fg contrast ≥ 4.5 for normal text, focus visible, labels tied to inputs, modal focus trap + Esc + restore focus, `aria-live="polite"` toasts/errors, semantic landmarks (`nav`, `main`), table `scope`/caption, status conveyed by text + color.
- Keyboard-operable board status moves (menu/select, no drag dependency).
- Breakpoints: ≥ 1024 desktop (fixed sidebar), 768–1023 collapsed icon rail or drawer, < 768 top bar + slide-in drawer, tables become horizontally scrollable or stacked cards; modals become bottom sheets/full-width. Tested at 375, 768, 1280.
- Reduced motion respected.

---

## 7. Testing strategy (per-phase gates)

| Layer | Tooling | What it proves | Runs |
|---|---|---|---|
| Unit | Vitest (node + jsdom) | Pure logic: host/slug parsing, dbName derivation, permission matcher, branding validation, contrast math, usage key/hour-floor/buffer merge, backoff schedule, adapter selection, host-mode/react guards | `npm run test:unit` |
| Integration | Vitest + Supertest + `mongodb-memory-server` | Real Express app against real MongoDB semantics: provisioning, auth/refresh rotation/reuse, cross-tenant probes, RBAC matrix per role × endpoint, guardrails, flags, branding, usage flush + sync + idempotency + backoff + lock, webhook signatures, audit rows | `npm run test:integration` |
| E2E | Playwright Chromium + `@axe-core/playwright` | Browser flows across subdomains: theme check, login, nav hiding, role edits, invite accept, projects/tasks, branding studio, billing sync, flags, 403 page, mobile viewport, axe scans | `npm run test:e2e` |
| Security audit | `scripts/verify-isolation.ts` (`npm run audit:isolation`) | PDF mid-project proof against a running API | P3 + P7 |
| Static | `tsc --noEmit`, ESLint, `npm run build`, `npm audit --omit=dev --audit-level=high` | Type safety, lint, production build, dependency risk | every phase |

**Test infrastructure**
- Integration: each test file starts one `MongoMemoryServer` (or `MongoMemoryReplSet` if needed) in `beforeAll`, sets `process.env.MONGODB_URI` + `MASTER_DB_NAME=tenantos_master`, builds the app via `createApp()`, and uses helpers `provisionTenant(slug, ownerEmail)` + `login(agent, slug, email, password)` (Supertest `set('Host', '<slug>.lvh.me')`). No `NODE_ENV=test` tenant-header bypass exists. Optional `TEST_MONGODB_URI` (Atlas test cluster) when binary download is unavailable.
- E2E: Playwright launches Chromium with `--host-resolver-rules=MAP *.lvh.me 127.0.0.1, MAP lvh.me 127.0.0.1`; `webServer` starts `npm run dev:e2e -w apps/api` (in-memory Mongo + seed + API on 4000) and `npm run dev -w apps/web` (Vite on 5173). Each phase adds its spec file; no spec is written that does not map to an AC.
- Every test carries an implicit contract: it must fail when the protected behavior breaks (no snapshot-only tests, no tests of framework internals).

**`npm run verify`** (root): `typecheck && lint && test:unit && test:integration && build`.

---

## 8. Step 6 — Phased roadmap (becomes `plan.md`)

> **Sub-phase & Skill Map:** See **[§14. Sub-Phased Execution & Skill Invocation Map](#14-sub-phased-execution--skill-invocation-map)** for every large phase broken into smaller single-prompt sub-phases (`P0`–`P7c`), which exact sections to check, and which installed skills to invoke for each.

**Execution protocol (the 6-step workflow applied):**
1. One build prompt = one phase only; read `spec.md` + `AGENTS.md` first.
2. Implement → run that phase's tests + `npm run verify` → click through the demo step in the browser → fix console errors.
3. Commit (`feat: …` / `chore: …`) only when the phase's acceptance checklist is fully green. If a later phase breaks something, `git checkout` back to the last green commit.
4. Do not start the next phase until the current demo step passes. Any scope change edits `spec.md` first.

### P0 — Docs & scaffold (≈ 0.5 day)
**Goal:** runnable empty skeleton + repo conventions committed.
- **Human prerequisite (outside code):** create MongoDB Atlas M0 cluster → database user → network access for your IP (dev) → copy SRV URI into root `.env` as `MONGODB_URI`. Generate `JWT_ACCESS_SECRET` (64 random bytes hex).
- **Tasks:** `git init`; write repo docs from this plan (`spec.md`, `AGENTS.md`, `DESIGN.md`, `plan.md`, `README.md`, `.gitignore`, `.env.example`); root `package.json` workspaces + scripts (`dev`, `build`, `typecheck`, `lint`, `test:*`, `verify`); `tsconfig.base.json`; `packages/shared` (error codes, slug rules, `dbName` helper); `apps/api` (Express app factory, env Zod schema, pino logger with redaction, requestId, error handler, `GET /api/v1/health`); `apps/web` (Vite React TS, styled-components `GlobalStyle` + tokens, Inter/JetBrains mono fontsource, Vite proxy `/api → 127.0.0.1:4000` with `changeOrigin:false`, `server.allowedHosts` incl. `.lvh.me`, placeholder page); ESLint/Prettier; Vitest configs.
- **Accept:** `npm run dev` starts API :4000 + web :5173; `http://lvh.me:5173/api/v1/health` → `{ data: { ok: true } }`; `http://northwind.lvh.me:5173` loads placeholder (no "Blocked request"); `npm run verify` green.
- **Tests:** health integration test (1). **Commit:** `chore: scaffold TenantOS monorepo`.

### P1 — Tenant resolution, provisioning & white-labeled entry (≈ 1.5 days)
**Goal (PDF Week 1):** wildcard subdomain resolution from the master DB + root portal creating a fully provisioned workspace + branded login shell.
- **API:** master DB connection; models `Tenant`, `User` (+ indexes); `tenantContext` (host parse, cache, root vs tenant, suspended → 403); `GET /public/tenant-config`; `GET /public/tenants/check-slug`; `POST /public/tenants` provisioning service (tenant record → tenant connection → seed system roles → owner user upsert/verify → admin member → active; rollback on failure); rate limit; `seed.ts` (northwind indigo `#4338CA`/`#0EA5E9`, kestrel emerald `#047857`/`#D97706`, users with password `DemoPass!234`: `admin@northwind.test`, `manager@northwind.test`, `viewer@northwind.test`; `admin@kestrel.test`, `manager@kestrel.test`, `viewer@kestrel.test`; `demo@tenantos.test` Admin northwind + Viewer kestrel; 3 projects + sample tasks each).
- **Web:** `host.ts` mode detection; RootPortal landing + Create workspace wizard (live slug check, color presets, owner fields, success link); `BrandingProvider` (blocking `tenant-config` fetch, CSS vars, title, favicon, monogram/logo, error screen for unknown slug); branded Login page UI (form submission wired in P2); `color.ts` contrast utility (unit-tested now, used visually for on-brand text).
- **Tests:** unit host parse/slug/dbName/contrast; integration config, check-slug, provisioning success + invalid/reserved/taken + rollback (forced failure); E2E root wizard creates a workspace and lands on its branded login; two seeded hosts show distinct name/color/title.
- **Accept:** AC1–AC4, AC22–AC23 (visual), seed idempotent; visiting both subdomains and a freshly created `stark` workspace shows distinct branding from one bundle.
- **Commit:** `feat: tenant resolution, provisioning and branded shell`.

### P2 — Connection pool, auth & sessions (≈ 1.5 days)
**Goal:** login/session lifecycle on isolated tenant DBs.
- **API:** `tenantPool` (LRU, `withTenantDb`, eviction, drain, stats); `createTenantModels` (members, roles, invites, projects, tasks, auditLogs); auth module: login (bcrypt + dummy hash, generic 401), refresh rotation + reuse detection, logout, `/auth/me`, `authenticate` middleware (mismatch audit + tokenVersion); cookie config; auth rate limiter; platform audit helper; `/ready` includes pool stats.
- **Web:** `apiClient` (memory token, single-flight refresh on 401, retry once); `AuthProvider` (silent refresh bootstrap, login/logout, `can()`); login page wired; protected `AppShell` (sidebar/topbar/user menu/logout) + `RequireAuth`; loading/error states.
- **Tests:** unit token hash/expiry/backoff-free pieces; integration auth suite (AC5–AC10): cookie attribute assertions (no Domain, Path, HttpOnly, SameSite), rotation, reuse revokes family + audit, logout, tokenVersion invalidation, mismatch 403 + audit; pool unit/integration (reuse, eviction closes, concurrent isolation).
- **Accept:** AC5–AC11; login works as seeded users on both hosts; unknown tenant 404; `/auth/me` returns permissions for Admin/Manager/Viewer.
- **Commit:** `feat: tenant connection pool and host-scoped auth sessions`.

### P3 — Projects & Tasks workspace + RBAC enforcement + mid-project audit (≈ 2 days)
**Goal (PDF Week 2 + Mid-Project Review):** real isolated data behind permissions, and the security/theme proof.
- **API:** `authorize(permission)` middleware (uses `req.auth.permissions` + shared matcher); permissions/roles read from tenant DB per request; projects CRUD + list filters/pagination; tasks CRUD + per-project `number` via atomic `$inc` on `projects.taskSeq`; assignee validation; `task:read` endpoints behind `requireFlag('tasks')`; tenant audit on project delete; audit helper.
- **Web:** Projects page (search, filter, table, create/edit/archive/delete modals, empty state); Project detail page (Board + List toggle, filters, task create/edit drawer, status move menu, delete); sidebar nav filtered by `can()`; `RequirePermission` + `/access-denied` page; dashboard KPI cards from list endpoints.
- **Security audit:** `scripts/verify-isolation.ts` (probes P1–P4 + table output + exit code); equivalent integration tests `isolation.test.ts` and interleaved-concurrency test; `platformAuditLogs` assertion (P5).
- **Tests:** RBAC matrix integration for Admin/Manager/Viewer over project/task endpoints; projects/tasks CRUD + validation; task numbering; E2E: admin login → create project/tasks → viewer login on same tenant sees read-only (no create button, status move absent) → direct `POST /projects` as viewer via request context → 403; E2E theme check: northwind vs kestrel distinct CSS vars/title/favicon; axe smoke on login + projects.
- **Accept:** AC11–AC17, AC25 (applied), AC26, SC2–SC4, SC6; `npm run audit:isolation` all PASS.
- **Commit:** `feat: isolated projects and tasks with permission-gated API and UI`.

### P4 — Dynamic RBAC management, team, invites, flags, audit log (≈ 2 days)
**Goal (PDF Week 3):** tenant admins manage roles/permissions/team/flags live.
- **API:** `GET /permissions` catalog; roles CRUD + guardrails (system immutable, catalog-only perms, no `*:*` for custom, role-in-use); members list/update/delete (last-admin guard, roleIds validation, tokenVersion bump, self-protection rules); invites create/list/revoke/accept (hash token, TTL, single-use, existing-user password verify, new-user creation, ALREADY_MEMBER/INVITE_PENDING); feature-flags GET/PATCH (audit); audit-logs list; `requireFlag` wiring.
- **Web:** Team page (members table, roles modal, suspend/remove confirms, invites table, revoke, invite modal → one-time link with Copy); Accept-invite page wired; Roles page (role list, permission matrix editor, new/edit custom role modals, delete); Feature Flags page (switches); Audit Log page (filter + pagination); `FeatureGate` for nav/routes.
- **Tests:** integration roles/users/invites/flags/audit incl. AC16–AC21, immediate-effect test (change role permissions → next request 200/403 without re-login), last-admin, invite flows; E2E: create "Billing Manager" role (`billing:read`, `billing:manage`, `project:read`) → assign to member → member sees Billing + Projects only; viewer direct URL → access-denied card; invite a new email → copy link → accept in new context → login with assigned role; toggle `tasks` off → nav item disappears + tasks API 403.
- **Accept:** AC16–AC21, SC5, SC6, SC8; PDF Week 3 review items.
- **Commit:** `feat: dynamic RBAC administration, invites and feature flags`.

### P5 — Branding Studio (≈ 1 day)
**Goal (PDF Week 2 theming, completed after RBAC so it is permission-gated):** self-serve white-label editing with contrast safety.
- **API:** `GET /branding`, `PATCH /branding` (validation, `branding:manage` + `customBranding` flag, cache invalidation, tenant audit).
- **Web:** Branding page: form (name, tagline, primary/secondary/accent colors with hex input + picker + presets, logo URL, radius select), live preview panel (mini sidebar, buttons, login card, monogram), live contrast badges (primary+secondary+accent vs chosen fg), Save/Reset, read-only state when flag off; saving updates `BrandingProvider` immediately (no reload) — verify title/favicon/CSS vars update; audit all pages for raw hex colors outside tokens.
- **Tests:** unit validation + contrast; integration branding PATCH (valid/invalid/403/flag-off/cache refresh via tenant-config); E2E studio: set `#FFD400` → preview shows dark on-brand text + AA badge; save → sidebar/button computed styles change; reload persists; kestrel admin cannot affect northwind.
- **Accept:** AC24–AC25, SC4.
- **Commit:** `feat: branding studio with live preview and contrast safeguards`.

### P6 — Metered billing pipeline & dashboard (≈ 1.5 days)
**Goal (PDF Week 4 part 1):** usage measured, synced hourly through an adapter, visible in a billing dashboard.
- **API:** `usageBuffer` (in-memory `Map`, `record`, `flush` with bulkWrite `$inc` upserts, re-queue on failure, 30 s timer, shutdown flush); `usageMeter` middleware on authenticated non-`/auth` routes (GET/HEAD → `read`, else `write`); models `usageBuckets`, `cronLocks`, `billingWebhookEvents`; providers (`BillingProvider` interface, `MockBillingAdapter`, `StripeBillingAdapter` with injected client + lazy customer create + `billing.meterEvents.create`); `syncUsageOnce({ includeCurrent, now })` with lease lock, selection filter, backoff, attempts cap; `usageSyncCron` (`5 * * * *` UTC, disabled when `NODE_ENV=test` or `SYNC_CRON_ENABLED=false`); endpoints `/billing/summary`, `/billing/plan`, `/billing/sync`, `/webhooks/stripe` (raw + signature + dedupe); scripts `sync-usage.ts`; `billingEmail` on tenants.
- **Web:** Billing page: plan card + status/provider badges, quota progress bar (≥80% warning, >100% overage), 24 h SVG stacked bar chart (read/write) with accessible labels, Sync now button, plan select (simulated, confirm), sync table with status badges & empty state; refetch after sync.
- **Tests:** unit buffer/hour floor/backoff/provider selection; integration AC27–AC32 (flush counts, sync mock idempotent, failure backoff & `failed` at 5, lock skip, stripe provider with fake client payload `event_name`/`identifier`/`value`/`customer`, webhook valid/invalid/dedupe, billing permission gating, plan switch audit); E2E: make API calls as admin → wait/force flush → Sync now → table shows `synced` + chart/used count grows; viewer has no billing nav, direct API 403.
- **Accept:** AC27–AC32, SC7; `npm run billing:sync -w apps/api -- --include-current` works against dev Atlas.
- **Commit:** `feat: metered usage pipeline, billing adapters and dashboard`.

### P7 — Polish, hardening, docs & final review (≈ 1.5–2 days)
**Goal (PDF Week 4 part 2 + Final Review):** portfolio-ready quality bar.
- **Polish:** consistent empty/loading/error/toast states across all pages; micro-interactions (hover, menu/modal transitions) only here, with reduced-motion; responsive pass at 375/768/1280; keyboard/focus audit; axe scans on key pages (login, dashboard, projects, roles, branding, billing) zero serious/critical; Lighthouse manual check (perf/a11y/best-practices) recorded in `docs/VERIFICATION.md`; bundle size sanity; zero console errors.
- **Hardening:** walk the §5 threat table and tick each control; verify rate limits; production cookie flags (`Secure`, no `Domain`); `npm audit --omit=dev --audit-level=high`; confirm no secrets in repo/history; error messages don't leak internals.
- **Docs:** `README.md` (what/why, architecture diagram, Atlas M0 setup runbook, env table, scripts, seed accounts, demo walkthrough, screenshot placeholders, limitations); `docs/ARCHITECTURE.md`; `docs/API.md`; `docs/SECURITY.md` (threat table + audit output); `docs/VERIFICATION.md` (command outputs + Lighthouse); tick `spec.md`/`plan.md` checklists; this plan's assumptions resolved.
- **CI (optional but included):** `.github/workflows/ci.yml` → install, lint, typecheck, unit, integration (memory server), build, Playwright E2E; upload traces on failure. If deployment desired, add `infra/` Dockerfiles + `Caddyfile` documented as **unverified locally** (no Docker on this machine).
- **Final review:** rerun `npm run verify`, `npm run test:e2e`, `npm run audit:isolation`; capture side-by-side screenshots of northwind vs kestrel; confirm SC1–SC9.
- **Accept:** §10 Definition of Done fully checked; PDF Final Review criteria.
- **Commit:** `docs: finalize verification, security proof and README` (+ separate commits per polish batch).

**Effort summary:** P0 0.5 d · P1 1.5 d · P2 1.5 d · P3 2 d · P4 2 d · P5 1 d · P6 1.5 d · P7 1.5–2 d → **≈ 11.5–12.5 focused days** (maps comfortably to the PDF's 4-week part-time schedule).

**PDF week → phase mapping:** Week 1 → P0+P1 · Week 2 → P2+P3 (+P5 theming studio; base theme lands in P1/P3) · Mid-Project Review → end of P3 · Week 3 → P4 · Week 4 → P6+P7 · Final Review → end of P7.

---

## 9. Local environment & configuration

### 9.1 Atlas M0 setup runbook (human, once, before P1 test against real DB)
1. Create a free MongoDB Atlas account → **Create cluster → M0 Free** (provider/region closest to you).
2. Database Access → add user (password saved).
3. Network Access → add current IP (and note your ISP IP may change; dev-only alternative `0.0.0.0/0` with strong password).
4. Connect → Drivers → copy SRV URI into root `.env`:
   ```env
   MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/?retryWrites=true&w=majority
   MASTER_DB_NAME=tenantos_master
   BASE_DOMAIN=lvh.me
   JWT_ACCESS_SECRET=<64-byte hex>
   PORT=4000
   ```
5. Nothing else is required locally: `northwind.lvh.me` / `kestrel.lvh.me` / `lvh.me` resolve to `127.0.0.1` via public DNS (no hosts-file edits). Integration/E2E tests do not touch Atlas (memory server).
6. Pool sizing note: M0 allows ~500 connections; cap 20 tenant connections × `maxPoolSize 5` + master `10` stays well under it.

### 9.2 Environment variables (`.env.example`)

| Var | Required | Default / example | Notes |
|---|---|---|---|
| `NODE_ENV` | ✅ | `development` | `production` enables `Secure` cookies, hides stack traces |
| `PORT` | — | `4000` | API port |
| `BASE_DOMAIN` | ✅ | `lvh.me` | Host suffix matched by `tenantContext`; CORS allowlist derives from it |
| `MONGODB_URI` | ✅ | Atlas SRV URI | Root `.env`; never committed |
| `MASTER_DB_NAME` | — | `tenantos_master` | Control-plane DB |
| `JWT_ACCESS_SECRET` | ✅ | 64-byte hex | Min 32 chars (Zod) |
| `ACCESS_TOKEN_TTL` | — | `15m` | jsonwebtoken duration |
| `REFRESH_TOKEN_TTL_DAYS` | — | `7` | Cookie + DB expiry |
| `MAX_TENANT_CONNECTIONS` | — | `20` | Pool LRU cap |
| `TENANT_IDLE_TTL_MS` | — | `600000` | Idle eviction (10 min) |
| `USAGE_FLUSH_INTERVAL_MS` | — | `30000` | Buffer flush cadence |
| `SYNC_CRON_SCHEDULE` | — | `5 * * * *` | Hourly at :05 UTC |
| `SYNC_CRON_ENABLED` | — | `true` | Set `false` in tests |
| `STRIPE_SECRET_KEY` | — | unset | When set → Stripe adapter (test-mode keys only) |
| `STRIPE_WEBHOOK_SECRET` | — | unset | Enables webhook verification |
| `STRIPE_METER_EVENT_NAME` | — | `tenantos_api_requests` | Meter event identifier |
| `LOG_LEVEL` | — | `info` | pino level |
| `VITE_BASE_DOMAIN` | ✅ (web) | `lvh.me` | Must equal API `BASE_DOMAIN` |
| `VITE_API_BASE` | — | `/api/v1` | Same-origin path |
| `API_URL` | — | `http://127.0.0.1:4000` | Used by `audit:isolation` script |

### 9.3 Root scripts

`npm run dev` (api + web concurrently) · `npm run seed -w apps/api` · `npm run billing:sync -w apps/api [-- --include-current]` · `npm run audit:isolation` · `npm run test:unit` · `npm run test:integration` · `npm run test:e2e` · `npm run typecheck` · `npm run lint` · `npm run build` · `npm run verify` · `npm run dev:e2e -w apps/api`.

---

## 10. Risks & mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| `*.lvh.me` blocked/slow DNS or Vite host check | Dev can't reach tenant hosts | Configure `server.allowedHosts` (`lvh.me`, `.lvh.me`); keep `changeOrigin:false`; offline fallback `BASE_DOMAIN=localhost` (Chrome resolves `*.localhost`) + Playwright host-resolver rules |
| Atlas M0 network hiccup / IP allowlist changes | Dev API errors | Clear `TENANT_NOT_FOUND` vs Mongo connection error messages; tests use memory server; document IP update step; 5 s server selection timeout |
| `mongodb-memory-server` binary download blocked | Integration tests can't run | Optional `TEST_MONGODB_URI` pointing to Atlas test databases (`tenantos_test_*`) as fallback; document |
| Mongoose "OverwriteModelError" across connections | Runtime crash on second tenant | Only `createTenantModels(conn)` factory using `conn.model(...)`; ESLint/no global tenant model exports |
| Pool leak/exhaustion as tenants grow | Resource exhaustion | Cap + idle eviction + close-on-evict tests; `inFlight` lease prevents closing mid-request; `/ready` stats |
| React 19 peer-dependency friction with a chosen lib | Install warnings | If any peer blocks, pin React 18.3 — no code changes required |
| Styled-components runtime theming producing class churn | Jank on theme change | Brand values only via CSS custom properties on `:root`; styled-components styles stay static |
| Stale tenant cache after branding/flag edits | Old theme/flags for up to 60 s | Invalidate cache on PATCH branding/flags/plan; test it |
| Usage buffer loss on crash (≤30 s of counts) | Under-billing window | Accepted MVP trade-off: flush on graceful shutdown + 30 s cadence; documented limitation |
| In-memory rate limiter/cache only correct for 1 API process | Limits bypassed when scaled | Documented single-instance scope; cron lease already DB-backed |
| Scope creep (email, SSO, handoff, DnD, dark mode, Checkout) | Slipped schedule | Explicit out-of-scope list §2.3; spec edit required |
| Flash of unbranded UI | Fails theme-check feel | Blocking `tenant-config` fetch before routes render; skeleton uses neutral platform tokens |
| Modal/form accessibility drift | axe failures late | Build shared `Modal`/`Field` primitives in P0/P3 with focus trap + labels; axe in E2E each phase |

---

## 11. Step 5 — Plan review self-check (scope challenge)

- **Smallest valuable version?** Yes: 5 pillars + Projects/Tasks only. Cut from draft: dark mode, workspace handoff, Stripe Checkout/Portal, OpenAPI/Swagger, DnD library, chart library, email service, deploy verification.
- **Sequencing rationale:** P1 needs only master DB + tenant DB creation (roles seeded early so P2 auth can compute permissions). P2/P3 establish isolation + the security audit before the RBAC admin surface (P4) exists. P5 after P4 so Branding Studio is guarded by real permissions. P6 last among features because usage counting and sync depend on authenticated business routes. P7 only polish/hardening — no feature work.
- **Testability:** every AC has a layer mapping (§7); no AC is "works correctly". Cross-tenant probes exist as integration tests and as the standalone audit script.
- **Blast radius / rollback:** phases are independently committed; schema changes are additive; tenant provisioning compensates on failure; feature flags give a runtime kill-switch for tasks/audit/branding.
- **Open questions resolved by defaults (confirm or override at review):** D5 TypeScript, D7 Projects & Tasks, D8 re-login per subdomain, light-only theme, simulated plan switch (no Checkout), seed names `northwind` / `kestrel`.

---

## 12. Definition of Done (whole project)

- [ ] SC1–SC9 proven (tests + manual demo).
- [ ] `npm run verify` green; `npm run test:e2e` green; zero serious/critical axe violations on key pages.
- [ ] `npm run audit:isolation` prints PASS for P1–P5.
- [ ] Two subdomains render distinct branding from one build with AA on-brand contrast; Branding Studio live preview works.
- [ ] Custom role + permission toggle changes API/UI access immediately; last-admin guard works; feature flags gate UI + API.
- [ ] Usage counts on authenticated calls; hourly sync via Mock adapter + Stripe adapter unit-tested; webhook signature verified; billing dashboard reflects synced buckets.
- [ ] No secrets in repo/history; `.env.example` complete; README runbook reproducible from clean clone.
- [ ] `spec.md`, `AGENTS.md`, `DESIGN.md`, `plan.md`, `docs/*` match the implementation; PDF mid-project + final review checklists checked.

---

## 13. Next steps after this plan is approved

1. Switch out of Plan mode → in Build mode, write `spec.md`, `AGENTS.md`, `DESIGN.md`, `plan.md` into the project root (derived from §2, §3, §6, §8) and `git init`.
2. Execute **P0** as the first build prompt, then stop for review/demo before P1.
3. You create the Atlas M0 cluster in parallel and place `MONGODB_URI` in `.env` (needed before seeding/real login in P1).

---

## 14. Sub-Phased Execution & Skill Invocation Map

Each larger phase from §8 is broken into **smaller, single-prompt sub-phases** (21 build sub-phases, plus optional `Pre-1`) paired with the exact sections of this plan to reference and the installed skills to invoke while executing that sub-phase.

> **Usage rule:** Invoke only the skills listed for the current sub-phase. Finish its tests and demo check before moving to the next sub-phase. For UI/design sub-phases (`P1c`, `P3b`, `P5b`, `P6c`, `P7a`), **scan `design-references.md` first** before making color, layout, chart, typography, or motion decisions.

### Pre-Build Review (Optional — Before `P0`)

| Sub-Phase | Est. | Sections to Check | Skills to Invoke | Purpose |
|---|---:|---|---|---|
| **Pre-1** — Final Spec & Plan Check | 15m | `§0`, `§1`, `§2`, `§11`, `§12` | `gstack-spec`, `gstack-plan-eng-review` *(or `gstack-autoplan`)* | Verify any *(assumed)* defaults (D5–D8) before writing code |

### P0 — Docs & Monorepo Scaffold (0.5 d)

| Sub-Phase | Est. | Sections to Check | Skills to Invoke | Deliverables / Done Signal |
|---|---:|---|---|---|
| **P0** — Scaffold & Conventions | 0.5 d | `§3.1`, `§3.2`, `§9.2`, `§9.3` | `architecture-patterns`, `backend-security-coder` | `git init`, workspace configs, `packages/shared` base, Express `/health` + pino redaction, Vite proxy (`allowedHosts: .lvh.me`), `npm run verify` green |

### P1 — Tenant Resolution, Provisioning & Branded Entry (1.5 d → 3 sub-phases)

| Sub-Phase | Est. | Sections to Check | Skills to Invoke | Deliverables / Done Signal |
|---|---:|---|---|---|
| **P1a** — Master DB & `tenantContext` | 0.5 d | `§2.5 (AC1–AC4)`, `§3.4`, `§3.5`, `§4` | `database-architect`, `api-design-principles`, `backend-security-coder` | Master connection, `Tenant`/`User` schemas + indexes, `Host`-only `tenantContext` + 60s cache, `GET /public/tenant-config`, `GET /public/tenants/check-slug` |
| **P1b** — Provisioning Service & Seed | 0.5 d | `§2.5 (AC2–AC3)`, `§3.5`, `§5 (T14)`, `§9.1` | `database-architect`, `backend-security-coder` | `POST /public/tenants` with compensating rollback, rate limit (10/hr/IP), idempotent `seed.ts` (`northwind` & `kestrel` + 3 projects each) |
| **P1c** — Root Portal, `BrandingProvider` & Login Shell | 0.5 d | `§2.5 (AC22–AC23)`, `§3.8`, `§6` | `gstack-design-consultation`, `impeccable`, `taste-copywriting`, `frontend-security-coder`, `wcag-audit-patterns` | `host.ts`, Root landing + Create Workspace wizard, blocking `BrandingProvider` + Light/Dark mode toggle (`[data-theme]`), `color.ts` WCAG contrast helper, branded Login UI shell |

### P2 — Connection Pool, Auth & Sessions (1.5 d → 3 sub-phases)

| Sub-Phase | Est. | Sections to Check | Skills to Invoke | Deliverables / Done Signal |
|---|---:|---|---|---|
| **P2a** — Bounded LRU `tenantPool` & Model Factory | 0.5 d | `§2.5 (AC11–AC13)`, `§3.5`, `§5 (T3, T12)` | `database-architect`, `architecture-patterns` | `tenantPool.ts` (LRU cap 20, 10m idle eviction, `withTenantDb` lease, `drainAll`), `createTenantModels(conn)`, `/ready` pool stats |
| **P2b** — Auth API, Cookies & Refresh Rotation | 0.5 d | `§2.5 (AC5–AC10)`, `§3.6`, `§4`, `§5 (T2, T4, T7, T10)` | `auth-implementation-patterns`, `backend-security-coder`, `threat-modeling-expert` | Login (bcrypt + dummy hash), host-only `HttpOnly` refresh cookie (no `Domain`), rotation + reuse family revocation, `authenticate` mismatch audit, `tokenVersion` check |
| **P2c** — Frontend `apiClient`, `AuthProvider` & `AppShell` | 0.5 d | `§3.6`, `§6` | `frontend-security-coder`, `impeccable`, `emil-design-eng` | In-memory access token, single-flight refresh on `401`, silent bootstrap, wired Login page, protected `AppShell` (sidebar, topbar, logout) |

### P3 — Projects, Tasks, RBAC Enforcement & Mid-Project Audit (2 d → 3 sub-phases)

| Sub-Phase | Est. | Sections to Check | Skills to Invoke | Deliverables / Done Signal |
|---|---:|---|---|---|
| **P3a** — `authorize` Guard + Projects & Tasks API | 0.75 d | `§2.5 (AC14–AC17)`, `§3.7`, `§4`, `§5 (T5, T9)` | `auth-implementation-patterns`, `api-design-principles`, `backend-security-coder` | `authorize(permission)` middleware, `projects` CRUD, `tasks` CRUD with atomic `taskSeq`, `requireFlag('tasks')`, assignee validation, audit on delete |
| **P3b** — Projects, Tasks Board/List UI & Guards | 0.75 d | `§2.5 (AC17, AC25–AC26)`, `§6` | `impeccable`, `taste-copywriting`, `emil-design-eng`, `wcag-audit-patterns`, `break-ui` | Dashboard KPIs, Projects table + modals, Project detail (Board/List toggle, status move menu, task drawer), `RequirePermission` + `/access-denied`, sidebar filtering |
| **P3c** — Mid-Project Security Audit & Theme Check | 0.5 d | `§5.1 (P1–P5)`, `§7`, `§8 (P3)` | `threat-modeling-expert`, `e2e-testing-patterns`, `gstack-cso` | `scripts/verify-isolation.ts` (`audit:isolation` PASS on P1–P5), `isolation.test.ts` + concurrency test, RBAC matrix test, E2E theme check + axe smoke |

### P4 — Dynamic RBAC Admin, Team, Invites, Flags & Audit (2 d → 3 sub-phases)

| Sub-Phase | Est. | Sections to Check | Skills to Invoke | Deliverables / Done Signal |
|---|---:|---|---|---|
| **P4a** — Roles CRUD, Members API & Last-Admin Guard | 0.75 d | `§2.5 (AC14–AC18, AC21)`, `§3.7`, `§4`, `§5 (T6, T11)` | `auth-implementation-patterns`, `backend-security-coder`, `api-design-principles` | `GET /permissions`, roles CRUD (no `*:*` on custom, system immutable, role-in-use guard), member update/delete (`tokenVersion` bump, last-admin guard) |
| **P4b** — Invites, Feature Flags & Audit Log API | 0.5 d | `§2.5 (AC19–AC21)`, `§3.5`, `§4`, `§5 (T10, T11)` | `auth-implementation-patterns`, `backend-security-coder` | Invites (32-byte hashed token, 7d TTL, single-use, accept flow), feature flags GET/PATCH + `requireFlag`, paginated `GET /audit-logs` |
| **P4c** — Team, Roles Matrix, Flags, Invite & Audit UI | 0.75 d | `§2.4`, `§6` | `impeccable`, `emil-design-eng`, `wcag-audit-patterns`, `break-ui`, `e2e-testing-patterns` | Team/Invites pages + copyable link, Accept Invite page, Roles permission matrix editor, Feature Flag switches, Audit Log viewer, `FeatureGate`, full RBAC E2E |

### P5 — Branding Studio (1 d → 2 sub-phases)

| Sub-Phase | Est. | Sections to Check | Skills to Invoke | Deliverables / Done Signal |
|---|---:|---|---|---|
| **P5a** — Branding API & Cache Invalidation | 0.25 d | `§2.5 (AC24)`, `§3.8`, `§4`, `§5 (T8)` | `backend-security-coder`, `api-design-principles` | `GET /branding`, `PATCH /branding` (hex + `https://` logo validation, `customBranding` flag, cache bust, audit log) |
| **P5b** — Branding Studio Live Preview & Contrast | 0.75 d | `§2.5 (AC24–AC25)`, `§3.8`, `§6` | `impeccable`, `wcag-audit-patterns`, `frontend-security-coder`, `break-ui`, `e2e-testing-patterns` | Form + side-by-side live preview, live AA/AAA contrast badges, instant `BrandingProvider` update, raw-hex audit, E2E `#FFD400` dark-fg check |

### P6 — Metered Billing Pipeline & Dashboard (1.5 d → 3 sub-phases)

| Sub-Phase | Est. | Sections to Check | Skills to Invoke | Deliverables / Done Signal |
|---|---:|---|---|---|
| **P6a** — Usage Buffer & Metering Middleware | 0.5 d | `§2.5 (AC27)`, `§3.3`, `§3.5`, `§10` | `architecture-patterns`, `database-architect` | In-memory `usageBuffer` (`read`/`write` per tenant/UTC hour), 30s `$inc` bulkWrite flush + shutdown flush, `usageMeter` on authed non-`/auth` routes |
| **P6b** — Billing Adapters, Cron, Webhook & API | 0.5 d | `§2.5 (AC28–AC32)`, `§4`, `§5 (T13)` | `backend-security-coder`, `api-design-principles`, `architecture-patterns` | `MockBillingAdapter` (default) + `StripeBillingAdapter` (behind `STRIPE_SECRET_KEY`), `syncUsageOnce` + `cron_locks` + retries/backoff, `POST /webhooks/stripe` raw HMAC, billing routes + CLI script |
| **P6c** — Billing Dashboard UI | 0.5 d | `§6`, `§7` | `impeccable`, `wcag-audit-patterns`, `e2e-testing-patterns` | Plan card + provider badge, quota bar (≥80% warn, >100% overage), 24h SVG stacked bar chart, Sync now, simulated plan switch, sync table + E2E |

### P7 — Polish, Hardening, CI/CD, Docs & Final Review (1.5–2 d → 3 sub-phases)

| Sub-Phase | Est. | Sections to Check | Skills to Invoke | Deliverables / Done Signal |
|---|---:|---|---|---|
| **P7a** — UI Polish, Motion, Mobile & A11y Pass | 0.5–0.75 d | `§6`, `§7` | `unslop`, `impeccable`, `taste-copywriting`, `animate`, `mobile-native`, `wcag-audit-patterns`, `break-ui` | Consistent empty/loading/error/toast states, Light/Dark contrast check, 140–180ms reduced-motion transitions, 375/768/1280 responsive check, full axe-core zero critical/serious scan |
| **P7b** — Security Hardening & Live QA Audit | 0.5 d | `§5`, `§5.1`, `§10` | `gstack-cso`, `gstack-qa`, `gstack-review` | Walk T1–T15 threat table, `npm audit --omit=dev --audit-level=high`, cookie/rate-limit check, rerun `audit:isolation` & full manual flow check |
| **P7c** — CI/CD, Docs & Final Ship | 0.5–0.75 d | `§9`, `§12`, `§13` | `github-actions-templates`, `cicd-automation-workflow-automate`, `gstack-document-generate`, `archify`, `gstack-ship` *(plus optional `docker-expert`, `api-documenter`)* | `.github/workflows/ci.yml`, `README.md` + `docs/{ARCHITECTURE,API,SECURITY,VERIFICATION}.md`, architecture/flow visuals (`archify`), optional unverified `infra/` Docker/Caddy docs, SC1–SC9 signed off |

### Quick Lookup: When You Need a Specific Skill Later
- **Stuck on a tricky bug / flaking test:** `gstack-investigate`
- **Auditing final code/diff before merging a phase:** `gstack-review`
- **Stress-testing components with extreme tenant names/counts/long emails:** `break-ui`
- **Tuning micro-interactions on menus/drawers/modals:** `emil-design-eng` + `animate`
- **Adding live deployment containers/TLS after MVP:** `docker-expert`
- **Updating release documentation:** `gstack-document-release`

