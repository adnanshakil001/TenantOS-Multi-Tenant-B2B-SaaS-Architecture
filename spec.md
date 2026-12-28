# TenantOS — Specification (`spec.md`)

> Derived from `tenantos-plan.md` (v1.2) (Project 2). Any scope change must update this file first.
> What's implemented so far is summarized in `README.md` (Build Status + implemented endpoints).

## Locked Decisions
- **Scope:** TenantOS only (Multi-Tenant B2B SaaS Architecture)
- **MVP Pillars (5):**
  1. `F1` Tenant resolution, provisioning & auth (`*.lvh.me` dev, root workspace portal, host-scoped refresh cookies)
  2. `F2` Physical data isolation (`tenantos_<slug>` database-per-tenant, bounded LRU connection pool)
  3. `F3` Dynamic RBAC, team invites, feature flags & tenant audit log (`resource:action`)
  4. `F4` White-label theming (CSS variables, auto-computed WCAG 2.2 AA foreground contrast, Light + Dark mode toggle)
  5. `F5` Metered billing (in-memory usage buffer, hourly cron sync, `MockBillingAdapter` default / `StripeBillingAdapter` behind `STRIPE_SECRET_KEY`)
- **Domain Module:** Projects & Tasks (mini Jira/Linear)
- **Database:** MongoDB Atlas M0 (`MONGODB_URI`); automated tests use `mongodb-memory-server`
- **Language & Styling:** TypeScript strict end-to-end; Styled Components 6 + CSS custom properties
- **Workspace Switching:** Re-login per subdomain (same email can hold distinct roles across tenants)
- **Seed Tenants:** `northwind` and `kestrel`

## Acceptance & Success Criteria
See `tenantos-plan.md` §1 (`SC1–SC9`) and §2.5 (`AC1–AC32`) for the complete numbered specification.

## Out of Scope (MVP)
- FleetGrid, StreamVault
- OAuth/SSO/SAML, 2FA, password reset, email sending (invites use copyable links)
- File uploads, Stripe Checkout/Portal, real charges
- Cross-tenant one-click handoff codes, i18n, mobile app, WebSockets, drag-and-drop Kanban library
- Redis, BullMQ, microservices, Swagger UI (concise `docs/API.md` instead)
