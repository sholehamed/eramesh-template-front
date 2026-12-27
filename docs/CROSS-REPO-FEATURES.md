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

Backend main `c50183fbca81d3ced589e0144d9bb1d59c0a8056`, frontend main `b822eb48afe377021aafdc8d95ef2abb1ac83fd6`. These are independently inspected revisions, not a released pair. Backend PR #18 passed 8/8 (including both real DB jobs); PostgreSQL host startup is still blocked. Frontend main has `src/app/features/app/app.routes.ts` exporting an empty route array, no mounted /dashboard subtree in app.routes.ts, legacy bearer auth and no shared BFF session integration. System CRUD screens are present but not proof that all new platform contracts are used; public signup checkout contains baseline mock debt. Do not call these Workspace, billing, system first-login or BFF features complete from backend CI alone.

| Slice | Backend contract | Angular status / next step |
|---|---|---|
| F04/F07 — Member email activation | POST /api/public/tenant-invitations/activate, token bound to tenant/email, hash-only DB, single use; PR #18 | Previously missing /auth/activate. This increment adds it, using fresh host resolution, shared password controls, exact same-origin request, tests and safe fragment handling. Angular CI and real HTTPS browser flow pending. |
| F04/F05/F07 — Workspace shell + navigation | GET /api/tenant/workspace, navigation/me, ui-access/me, admin-capabilities | OPEN. Empty app route subtree. Implement host-bound BFF auth/session guard, shared shell, effective access and backend-derived menu. Do not hardcode menu or rely on cached tenant ID. |
| F07 — Pending members, invite and audit | /api/tenant/workspace/members, /{id}/invitations, /audit, effective-permissions | OPEN. Workspace shell prerequisite. Implement shared grid, shared forms, guarded create/invite, no-email/inactive/forbidden handling, audit, permission detail. Activation page alone is not the Owner workflow. |
| F04/F07 — Initial credential Tenant/System | Tenant temporary-password, tenant-login/resolve, tenant-first-login/start and complete; System first-login equivalents | OPEN. Backend provider and frontend login/step-up UI work remaining; no storing temporary secrets. |
| F07 — Tenant branches, roles, groups and grants | Workspace branches, roles, groups, assignments, versions, permissions and audit endpoints | OPEN. Shared grid/forms, conflict refresh and effective permission/navigation; backend PR #17 verified both engines, no matching Workspace pages at inspected frontend main. |
| F07 — Onboarding/commerce | Workspace subscription, orders, usage and public catalog/signup | OPEN. Replace mock baseline with real contract and product-independent UI, verify checkout and usage states. |
| F06 — Platform/System administration | System CRUD plus granular capabilities, provisioning, grant/audit and catalog APIs | PARTIAL baseline screens; audit actual endpoints/guards and finish remaining client flows, not a certification. |
| F04/F08 — Session, provider and deployment | BFF cookie/CSRF, server-side security, both provider deployment gates | OPEN. Existing frontend bearer flows are legacy; implement reviewed BFF session integration. No production deployment until paired evidence and explicit approval. |

## Activation slice acceptance

The new route is public and deliberately does not require the future Workspace shell. The email fragment is removed at app initialization before router navigation, kept only in memory, and never accepted from a query parameter or sent in a URL. Fresh current-host server resolution obtains the slug, not a user-entered tenant ID or cached browser context. Shared password input is reused with new-password autocomplete; backend checks remain authoritative. Submit is single-flight, password values cleared on response/destroy, failures are generic, no auto retry. Success only on actual activated=true; existing login link does not certify tenant dashboard or BFF. Unit/HTTP tests are synthetic; run front CI and live TLS/mail/activation E2E on both provider validations before closing. Existing legacy login and owner administration are separate open work.

## Increment evidence

Backend PR #18 exact head `ac20817b1fb1d4388fa8e34e201b810eba3160d8`: 8/8 checks passed, merged. Runs: https://github.com/sholehamed/eramesh-template-back/actions/runs/52075891090, https://github.com/sholehamed/eramesh-template-back/actions/runs/52075891092, https://github.com/sholehamed/eramesh-template-back/actions/runs/52075891101. Next related PRs track the frontend activation and synchronized policy; CI pending. No new backend endpoint or schema, AutoMapper update, external email, real credentials or deployment.
