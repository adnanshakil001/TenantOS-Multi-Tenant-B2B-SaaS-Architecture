# TenantOS — Design System (`DESIGN.md`)

**Concept:** *Quiet operator console around loud tenant brands.* Neutral, calm chrome; tenant brand colors appear only where they carry meaning (primary CTAs, active nav, focus rings, monogram tile).

## Modes
- **Persuade:** Root portal landing, create-workspace wizard, tenant login, invite accept.
- **Operate:** Dashboard, projects, tasks, team, roles, feature flags, branding studio, billing, audit.

## Theme Architecture
- **Platform surfaces (Light + Dark mode):** Controlled via `data-theme="light" | "dark"` on `<html>`, persisted in `localStorage`, defaulting to `prefers-color-scheme`.
- **Tenant brand tokens (dynamic):** `--brand-primary`, `--brand-primary-hover`, `--brand-primary-active`, `--brand-on-primary`, `--brand-accent`, `--brand-on-accent`, `--brand-secondary`, `--brand-radius`.
- **Typography:** `Inter Variable` (UI) and `JetBrains Mono` (keys, IDs, tabular usage metrics).
- **Focus & Motion:** `outline: 2px solid var(--brand-primary); outline-offset: 2px`; transitions 140–180ms ease-out; honor `prefers-reduced-motion`.
- **WCAG 2.2 AA:** Auto-pick `#FFFFFF` or `#0F172A` for on-brand text based on relative luminance contrast ratio.

Full token table and screen map: see `tenantos-plan.md` §6.
