# Cross-repository feature parity and client catch-up

Status: implementation inventory and required delivery gate, not release certification. Applies identically to both template repos. See [roadmap](TEMPLATE-ROADMAP.md) and [delivery acceptance](DEPLOYMENT-AND-ACCEPTANCE.md).

## Rules for every increment

1. Inspect both main revisions and the actual server route, request/response, error states, feature flag, effective permission and seed/registry, as applicable. Inspect the matching Angular service, route and shared controls, not another product's repo.
2. Use the same feature ID in paired PRs; link related PRs and exact compatibility revisions. New/changed user-visible contracts require real UI and server checks, unless the missing prerequisite is listed here and the feature remains open. Merge server-compatible additive contracts before dependent client; never deploy mismatched revisions.
3. Internal-only provider/observability refactors may have no frontend code change if the existing client really implements the contract. Record client paths and unchanged semantics; no cosmetic PR or fake status.
4. Implement the UI using actual shared grids, forms, actions and existing transport, extend shared primitives once if needed, not raw fields/tables. Handle negative, pending, disabled, empty, loading, conflict, unauthorized and success. Register route and permissions using the existing authoritative metadata/navigation and Core Seed; never bypass authorization.
5. For completed features verify both exact-head builds/tests, real SQL Server and PostgreSQL API behavior and (when applicable) real browser exercise via the compatible pair; record results separately. Unit/mock tests are not browser or production proof. A failed/missing check remains open.
6. Keep this inventory synchronized in both repos. Do not mark unrelated milestone boxes complete. Preserve user decision to leave AutoMapper version unchanged.

## Snapshot assessed 2026-12-27

Backend main `fcab5e1359eb98107391bae9da0f54466366e2dc`, frontend main `c97b54d06c103007210c176d9c483611ea1aadcc`. Prior paired PRs #19/#8 merged after exact-head checks. This increment mounts the first Workspace pages and integrates the opt-in BFF cookie path. PostgreSQL host startup remains blocked; BFF SQL Server persistence and supported host/callback configuration remain mandatory. System CRUD screens are present but legacy bearer auth remains; public signup checkout contains baseline mock debt. Do not call Workspace, billing, first-login or BFF complete from backend CI alone.

| Slice | Backend contract | Angular status / next step |
|---|---|---|
| F04/F07 — Member email activation | POST /api/public/tenant-invitations/activate, token bound to tenant/email, hash-only DB, single use; PR #18 | Previously missing /auth/activate. This increment adds it, using fresh host resolution, shared password controls, exact same-origin request, tests and safe fragment handling. Angular PR #8 checks passed; real HTTPS browser flow pending. |
| F04/F05/F07 — Workspace shell + navigation | GET /api/tenant/workspace, navigation/me, ui-access/me, admin-capabilities | PARTIAL. This increment mounts /dashboard and /dashboard/business in the existing shell, loads cookie session, summary, live navigation and UI access. Only mounted local routes are shown; privileged pages and real browser proof remain open. No cached tenant ID. |
| F07 — Pending members, invite and audit | /api/tenant/workspace/members, /{id}/invitations, /audit, effective-permissions | OPEN. Workspace shell prerequisite. Implement shared grid, shared forms, guarded create/invite, no-email/inactive/forbidden handling, audit, permission detail. Activation page alone is not the Owner workflow. |
| F04/F07 — Initial credential Tenant/System | Tenant temporary-password, tenant-login/resolve, tenant-first-login/start and complete; System first-login equivalents | OPEN. Backend provider and frontend login/step-up UI work remaining; no storing temporary secrets. |
| F07 — Tenant branches, roles, groups and grants | Workspace branches, roles, groups, assignments, versions, permissions and audit endpoints | OPEN. Shared grid/forms, conflict refresh and effective permission/navigation; backend PR #17 verified both engines, no matching Workspace pages at inspected frontend main. |
| F07 — Onboarding/commerce | Workspace subscription, orders, usage and public catalog/signup | OPEN. Replace mock baseline with real contract and product-independent UI, verify checkout and usage states. |
| F06 — Platform/System administration | System CRUD plus granular capabilities, provisioning, grant/audit and catalog APIs | PARTIAL baseline screens; audit actual endpoints/guards and finish remaining client flows, not a certification. |
| F04/F08 — Session, provider and deployment | BFF cookie/CSRF, server-side security, both provider deployment gates | PARTIAL. Workspace entry, identity continuation and current-session logout now use BFF/identity cookies and CSRF; System legacy bearer flow is unchanged. Initial-password challenge UI, other BFF routes, live TLS/browser proof and PostgreSQL host are open. No production deployment until paired evidence and explicit approval. |

## Activation slice acceptance

The new route is public and deliberately does not require the future Workspace shell. The email fragment is removed at app initialization before router navigation, kept only in memory, and never accepted from a query parameter or sent in a URL. Fresh current-host server resolution obtains the slug, not a user-entered tenant ID or cached browser context. Shared password input is reused with new-password autocomplete; backend checks remain authoritative. Submit is single-flight, password values cleared on response/destroy, failures are generic, no auto retry. Success only on actual activated=true; existing login link does not certify tenant dashboard or BFF. Unit/HTTP tests are synthetic; run front CI and live TLS/mail/activation E2E on both provider validations before closing. Existing legacy System login and owner administration are separate open work.

## Increment evidence

Backend PR #18 exact head `ac20817b1fb1d4388fa8e34e201b810eba3160d8`: 8/8 checks passed, merged. Runs: https://github.com/sholehamed/eramesh-template-back/actions/runs/52075891090, https://github.com/sholehamed/eramesh-template-back/actions/runs/52075891092, https://github.com/sholehamed/eramesh-template-back/actions/runs/52075891101. Next related PRs track the frontend activation and synchronized policy; CI pending. No new backend endpoint or schema, AutoMapper update, external email, real credentials or deployment.


Backend PR #19 exact head `f988c19a7d90595a5c4c88cc54dd417f3276bb4e`: 8/8 successful, merged. Runs: https://github.com/sholehamed/eramesh-template-back/actions/runs/52077654590, https://github.com/sholehamed/eramesh-template-back/actions/runs/52077654617, https://github.com/sholehamed/eramesh-template-back/actions/runs/52077654599. Frontend PR #8 exact head `b9081b5e8d61b09c4d6bd9331bf4ab872068d857`: 6/6 successful, merged. Runs: https://github.com/sholehamed/eramesh-template-front/actions/runs/52077652099, https://github.com/sholehamed/eramesh-template-front/actions/runs/52077652096, https://github.com/sholehamed/eramesh-template-front/actions/runs/52077652100.

## Workspace browser foundation acceptance (next paired PRs)

- Same-origin tenant entry uses /bff/auth/login; only a validated local /api/connect/authorize continuation reaches interactive identity login, with CSRF and existing shared password/CAPTCHA controls. Only HTTP 204 resumes authorization; restricted first-password response stops with explicit feedback until the separate challenge UI exists.
- Read /bff/session first; reject unauthenticated, non-tenant or malformed context. Read summary, navigation and access using the cookie only, never send a client TenantId or bearer credentials. Reject mismatched tenant identity and clear all state on error. Use distinct 401/403/unavailable feedback.
- Reuse PanelLayout, SidebarMenuItem, PageHeader, CountWidget, Material controls and theme. No static permission grants; only exact mounted local menu routes appear, no external or unimplemented menu targets. The two current page roots are authenticated-reader routes per backend catalog; future privileged routes require their exact PAGE guard and ACTION decisions plus server write authorization.
- Logout bootstraps BFF CSRF and calls POST /bff/auth/logout. This ends the current BFF ticket only, not the upstream identity session. No fabricated paid status. No new backend runtime code, schema, package or seed; existing provider limits apply. HTTP mocks and parser tests added; CI and live HTTPS E2E pending. Check real identity callback, cookie flags, tenant denial, menu, logout, mobile, theme and both engine deployment gates before closure.
