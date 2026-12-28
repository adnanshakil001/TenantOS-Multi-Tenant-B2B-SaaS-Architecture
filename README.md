# TenantOS — Multi-Tenant B2B SaaS Architecture

**TenantOS** gives every company (tenant) a physically isolated MongoDB database, a white-labeled workspace, and dynamic role-based permissions behind wildcard subdomains (`northwind.lvh.me`, `kestrel.lvh.me`) — served from a single deployment.

> Derived from **Project 2** of *Advanced MERN Stack Engineering (Vol. IV)*.

---

## Why TenantOS?

Standard B2B tutorials put a `companyId` field on every document in one shared database. If a single developer forgets a `where` clause, Company A can read Company B's data.

TenantOS eliminates that entire failure class:
- **Physical Database-per-Tenant:** Each tenant gets its own MongoDB database (`tenantos_<slug>`). Models are bound per connection (`createTenantModels(conn)`), never globally.
- **Strict `Host`-Only Tenant Resolution:** Tenant identity is parsed strictly from the `Host` header suffix-matched to `BASE_DOMAIN` — `X-Tenant-Slug` header spoofing is ignored in every environment.
- **White-Labeling with WCAG 2.2 AA Contrast:** Subdomains fetch branding before rendering and inject CSS custom properties (`--brand-*`), auto-picking light or dark foreground text (`#FFFFFF` / `#0F172A`), with full Light + Dark mode support (`[data-theme]`).
- **Compensating Rollback Provisioning:** If creating a workspace fails midway, TenantOS drops the partially created tenant database and deletes the Master control-plane record.

---

## Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>northwind.lvh.me:5173<br/>kestrel.lvh.me:5173<br/>lvh.me:5173 (root)"]
    Vite["Vite Dev Server (:5173)<br/>/api proxy (changeOrigin: false)"]
    API["Express 5 API (:4000)<br/>requestId → pino → helmet → cors → tenantContext"]
    Cache["Tenant Metadata Cache<br/>(60s TTL, invalidate on edit)"]
    Master[("Master DB: tenantos_master<br/>tenants · users")]
    TenantA[("Tenant DB: tenantos_northwind<br/>roles · members · invites<br/>projects · tasks · auditLogs")]
    TenantB[("Tenant DB: tenantos_kestrel<br/>roles · members · invites<br/>projects · tasks · auditLogs")]

    Browser --> Vite --> API
    API --> Cache
    Cache -- miss --> Master
    API -- "Host: northwind.*" --> TenantA
    API -- "Host: kestrel.*" --> TenantB
```

#### Request Resolution & Security Guard Flow

```mermaid
sequenceDiagram
    autonumber
    actor Client as Browser / Client
    participant MW as tenantContext Middleware
    participant Cache as Metadata Cache (60s)
    participant Master as Master DB (tenantos_master)
    participant Route as Public / Protected Route

    Client->>MW: Request (Host: northwind.lvh.me:5173)
    MW->>MW: parseTenantHost(Host, BASE_DOMAIN)<br/>ignores X-Tenant-Slug header
    alt Invalid / multi-level / reserved host
        MW-->>Client: 404 TENANT_NOT_FOUND
    else Apex host (lvh.me / www.lvh.me)
        MW->>Route: req.hostKind = "root"
    else Single-label tenant slug
        MW->>Cache: lookup(slug)
        Cache-->>MW: miss
        MW->>Master: Tenant.findOne({ slug })
        alt Tenant missing
            MW-->>Client: 404 TENANT_NOT_FOUND
        else Tenant suspended
            MW-->>Client: 403 TENANT_SUSPENDED
        else Tenant active
            MW->>Cache: cache tenant (60s TTL)
            MW->>Route: req.tenant attached (no dbName leaked)
        end
    end
```

#### Atomic Tenant Provisioning & Compensating Rollback

```mermaid
flowchart TD
    Req["POST /api/v1/public/tenants<br/>(root host · 10/hr/IP limit · Zod strict)"] --> Check{"Valid & unused slug?"}
    Check -- "Invalid" --> E422["422 SLUG_INVALID"]
    Check -- "Reserved / Taken" --> E409["409 SLUG_RESERVED / SLUG_TAKEN"]
    Check -- "Yes" --> M1["Create Master Tenant<br/>(status: provisioning)"]
    M1 --> T1["Open isolated tenantos_&lt;slug&gt; DB<br/>& bind models via createTenantModels(conn)"]
    T1 --> T2["Seed 3 system roles<br/>(Admin, Manager, Viewer)"]
    T2 --> T3["Upsert global User (bcrypt 12)<br/>& create Admin Member"]
    T3 --> M2["Flip Master Tenant to active<br/>& invalidate cache"]
    M2 --> OK["201 Created { slug, name, url }"]
    T1 -. "Any error" .-> RB["Compensating Rollback:<br/>dropDatabase() + delete Master Tenant"]
    T2 -. "Any error" .-> RB
    T3 -. "Any error" .-> RB
```

### Workspace Structure

```text
├── packages/shared/       # Single source of truth: error codes, slug rules, RBAC catalog, Zod schemas
├── apps/api/              # Express 5 + TypeScript + Mongoose 8 + Pino (redacted) + Zod
│   └── src/
│       ├── config/        # Zod-validated env loader (resolves repo-root .env)
│       ├── db/            # Master DB, bounded LRU tenantPool, isolated tenantModels factory
│       ├── lib/           # host parser, bcryptjs hashing, AppError, pino logger
│       ├── middleware/    # requestId, tenantContext, validateBody, errorHandler
│       ├── modules/       # health, public, tenants (provisioning + rollback)
│       ├── scripts/       # idempotent seed.ts (northwind & kestrel)
│       └── tests/         # unit + integration (mongodb-memory-server)
└── apps/web/              # React 19 + Vite + TypeScript + Styled Components 6
    └── src/
        ├── context/       # ThemeContext (Light/Dark) + BrandingProvider (CSS vars, favicon, title)
        ├── lib/           # host mode parser, WCAG 2.2 luminance/contrast engine
        ├── components/ui/ # Monogram (with https:// logo fallback), ThemeToggle
        ├── pages/root/    # RootPortal landing + Create Workspace wizard
        ├── pages/auth/    # White-labeled LoginShell
        └── styles/        # tokens.ts + GlobalStyle.ts
```

---

## Build Status

| Phase | Milestone | Status |
|---|---|---|
| **P0** | Monorepo scaffold, shared contracts, Express `/health`, Vite proxy (`.lvh.me`) | ✅ Done |
| **P1a** | Master DB (`tenants`, `users`), `Host`-only `tenantContext`, 60s cache, `/ready` | ✅ Done |
| **P1b** | Atomic tenant provisioning (`POST /public/tenants`) + rollback + `seed.ts` | ✅ Done |
| **P1c** | Root portal, Create Workspace wizard, `BrandingProvider`, Light/Dark mode, WCAG contrast | ✅ Done |
| **P2a** | Bounded LRU `tenantPool` (`withTenantDb` lease, idle eviction, `drainAll`) + `/ready` pool stats | ✅ Done |
| **P2b–P2c** | JWT auth, host-scoped refresh cookies, `AppShell` | ⏳ Next |
| **P3a–P3c** | Projects & Tasks CRUD, `authorize` guard, Mid-Project Security Audit (`audit:isolation`) | ⏳ Planned |
| **P4a–P4c** | Dynamic RBAC matrix UI, invites, feature flags, tenant audit log | ⏳ Planned |
| **P5a–P5b** | Self-serve Branding Studio with live preview & contrast badges | ⏳ Planned |
| **P6a–P6c** | Metered API usage buffer, hourly cron, Mock/Stripe adapter, billing dashboard | ⏳ Planned |
| **P7a–P7c** | UI polish, mobile/a11y pass, security hardening, CI/CD, final docs | ⏳ Planned |

---

## Quick Start

### 1. Prerequisites
- **Node.js `>=20`** (tested on `v24.15.0`)
- A free **MongoDB Atlas M0** cluster (no local `mongod`, Docker, or Redis required)

### 2. Configure Environment
Copy `.env.example` to `.env` and fill in your values:

```env
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MASTER_DB_NAME=tenantos_master
BASE_DOMAIN=lvh.me
JWT_ACCESS_SECRET=<64-byte random hex>
PORT=4000
MAX_TENANT_CONNECTIONS=20
TENANT_IDLE_TTL_MS=600000
VITE_BASE_DOMAIN=lvh.me
VITE_API_BASE=/api/v1
```

> **Windows DNS note:** If Node's default DNS fails SRV lookups (`ECONNREFUSED`), `apps/api/src/db/master.ts` automatically falls back to `8.8.8.8` / `1.1.1.1` for SRV resolution.

### 3. Install, Seed & Run

```bash
npm install
npm run seed -w apps/api    # creates northwind & kestrel on Atlas M0
npm run dev                 # starts API (:4000) and Web (:5173)
```

Open in your browser (**no `/etc/hosts` editing needed** — `*.lvh.me` resolves to `127.0.0.1` via public DNS):
- **Root portal (create new workspace):** `http://lvh.me:5173`
- **Northwind Logistics (indigo):** `http://northwind.lvh.me:5173`
- **Kestrel BioLabs (emerald):** `http://kestrel.lvh.me:5173`
- **API health / readiness:** `http://lvh.me:5173/api/v1/health` · `http://lvh.me:5173/api/v1/ready`

---

## Currently Implemented API Endpoints (`/api/v1`)

| Method & Path | Host Scope | Purpose |
|---|---|---|
| `GET /health` | Any | Liveness check (`{ data: { ok: true, uptime } }`) |
| `GET /ready` | Any | Master DB readiness ping + aggregate tenant pool stats |
| `GET /public/tenant-config` | Tenant subdomain | Public branding JSON (`slug`, `name`, `branding` only — never `dbName`) |
| `GET /public/tenants/check-slug?slug=` | Root (`lvh.me`) | Live slug availability (`available` / `invalid` / `reserved` / `taken`) |
| `POST /public/tenants` | Root (`lvh.me`) | Provisions tenant DB, 3 system roles, owner user/member (10/hr/IP limit, rollback on failure) |

All error responses use a consistent envelope:
```json
{
  "error": {
    "code": "TENANT_NOT_FOUND",
    "message": "Workspace not found.",
    "requestId": "req_..."
  }
}
```

---

## Scripts

```bash
npm run dev                 # Run apps/api (:4000) and apps/web (:5173) concurrently
npm run build               # Build packages/shared, apps/api, and apps/web
npm run typecheck           # Strict TypeScript check across all workspaces
npm run lint                # ESLint across packages & apps
npm run test:unit           # Vitest unit tests (shared, api, web)
npm run test:integration    # Vitest integration tests (mongodb-memory-server)
npm run verify              # Run typecheck + lint + test:unit + test:integration + build
npm run seed -w apps/api    # Idempotently seed northwind & kestrel
```

---

## Security Baseline
- Tenant identity derived strictly from `Host` header (never body/query/`X-Tenant-Slug`).
- Mongoose `sanitizeFilter: true` enabled globally against NoSQL operator injection.
- Pino logger redacts `authorization`, `cookie`, `set-cookie`, `password`, and tokens.
- Strict Zod `.strict()` payload validation, `helmet` security headers, `100kb` JSON body limit, and `BASE_DOMAIN`-scoped CORS regex.
- Password hashing via `bcryptjs` (cost `12`).

---

## Documentation
- [spec.md](spec.md) — Locked decisions, MVP pillars, acceptance scope
- [plan.md](plan.md) — Sub-phase checklist (`P0`–`P7c`)

> Local-only (gitignored) working files: `AGENTS.md`, `DESIGN.md`, `design-references.md`, `tenantos-plan.md`, `progress.md`.
