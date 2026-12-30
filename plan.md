# TenantOS — Build Plan (`plan.md`)

Single source of truth for execution order. Detailed acceptance criteria, threat model, and skill map live in `tenantos-plan.md` (v1.2).
> What's implemented so far is summarized in `README.md` (Build Status + implemented endpoints).

- [x] **Pre-1:** Spec & plan review locked (`D1–D8`, Atlas M0, Mock-first billing, Dark mode, `taste-copywriting`)
- [x] **P0:** Docs & monorepo scaffold
- [x] **P1a:** Master DB schemas & `tenantContext`
- [x] **P1b:** Provisioning service, rollback & seed script (`northwind`, `kestrel`)
- [x] **P1c:** Root portal, `BrandingProvider` (+ Light/Dark toggle) & Login shell
- [x] **P2a:** Bounded LRU `tenantPool` & `createTenantModels`
- [x] **P2b:** Global identity auth, host-only cookies & refresh rotation
- [x] **P2c:** Web `apiClient`, `AuthProvider` & protected `AppShell`
- [x] **P3a:** `authorize` guard + Projects & Tasks API
- [x] **P3b:** Projects, Tasks Board/List UI & permission guards
- [x] **P3c:** Mid-Project Security Audit (`audit:isolation` P1–P5) & theme check
- [ ] **P4a:** Roles CRUD, members API & last-admin guard
- [ ] **P4b:** Invites, feature flags & tenant audit log API
- [ ] **P4c:** Team, Roles Matrix, Flags, Invite Accept & Audit UI
- [ ] **P5a:** Branding API & cache invalidation
- [ ] **P5b:** Branding Studio live preview & WCAG contrast badges
- [ ] **P6a:** `usageBuffer` & `usageMeter` middleware
- [ ] **P6b:** Billing adapters (Mock/Stripe), hourly cron & webhook
- [ ] **P6c:** Billing dashboard UI (quota bar, 24h SVG chart, sync table)
- [ ] **P7a:** UI polish, motion, mobile & a11y pass
- [ ] **P7b:** Security hardening & live QA audit
- [ ] **P7c:** CI/CD workflow, docs & final review
