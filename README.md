# TenantOS — Multi-Tenant B2B SaaS Architecture

Physical database-per-tenant SaaS control plane behind wildcard subdomains (`northwind.lvh.me`, `kestrel.lvh.me`), featuring dynamic RBAC, white-label theming (Light + Dark mode), and metered API billing.

## Workspaces
- `packages/shared` — Error codes, tenant slug rules, `dbName` derivation, shared schemas
- `apps/api` — Express 5 + TypeScript + Mongoose + pino + Zod
- `apps/web` — React 19 + Vite + TypeScript + Styled Components 6

## Quick Start
1. Copy `.env.example` to `.env` and fill in `MONGODB_URI` (Atlas M0) and `JWT_ACCESS_SECRET`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start API (`:4000`) and Web (`:5173`):
   ```bash
   npm run dev
   ```
4. Verify:
   - API health: `http://lvh.me:5173/api/v1/health`
   - Root portal: `http://lvh.me:5173`
   - Tenant subdomain: `http://northwind.lvh.me:5173`

## Scripts
- `npm run dev` — Run `apps/api` and `apps/web` concurrently
- `npm run build` — Build `shared`, `api`, and `web`
- `npm run typecheck` — Strict TypeScript check across workspaces
- `npm run lint` — ESLint across workspaces
- `npm run test:unit` — Vitest unit tests
- `npm run test:integration` — Vitest integration tests
- `npm run verify` — Run `typecheck`, `lint`, `test:unit`, `test:integration`, and `build`
