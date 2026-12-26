# TenantOS — Agent & Engineering Rules (`AGENTS.md`)

> Always read `spec.md` and `AGENTS.md` before starting any build sub-phase.

## Architecture & Security Invariants
1. **Tenant Isolation:** Touch tenant data **only** through `req.tenantModels` (bound to the request's tenant connection). Never call global `mongoose.model()` for tenant schemas or import master models for tenant data.
2. **Tenant Identity:** Derive tenant strictly from the `Host` header suffix-matched to `BASE_DOMAIN` in `tenantContext`, and cross-check against JWT claims in `authenticate`. Never read tenant IDs, slugs, or `dbName` from body, query, params, or `X-Tenant-Slug`.
3. **Middleware Order:** `authenticate → [requireFlag] → authorize(permission) → validate(schema) → controller`. No ad-hoc permission checks inside controllers.
4. **Validation:** Validate every input with shared Zod `.strict()` schemas; validate IDs as 24-hex ObjectIds; cap list `limit` at `100`.
5. **Responses & Errors:**
   - Single: `{ data }`
   - List: `{ data, meta }`
   - Error: `{ error: { code, message, requestId, details? } }`
   - Throw `AppError`; never leak stack traces, DB names, or secrets.
6. **Secrets & Logging:** Redact `authorization`, `cookie`, `set-cookie`, and `password` in pino logs. Never store access tokens in `localStorage`/`sessionStorage`.
7. **Frontend Styling:** Use tokens and CSS custom properties only (`[data-theme="light"|"dark"]` + `--brand-*`). No raw hex colors in components outside token files. No Tailwind, MUI, AntD, Chakra, Bootstrap, Redux, or chart libraries.
8. **Design References:** Before making UI/color/typography/chart/motion decisions in `P1c`, `P3b`, `P5b`, `P6c`, or `P7a`, scan `design-references.md` first (gitignored local file if present).
9. **Verification & Commits:** Every behavior change ships with tests. Run `npm run verify` before committing each sub-phase (`feat: ...`, `test: ...`, `chore: ...`).

## Naming
- Modules / utilities: `camelCase.ts`
- React components: `PascalCase.tsx`
- Tests: `kebab-case.test.ts` / `kebab-case.spec.ts`
