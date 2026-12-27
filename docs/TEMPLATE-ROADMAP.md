# EraMesh template stabilization roadmap

Status: PROPOSED — no implementation or certification is implied by this document.
Decision baseline: 2026-12-26. Applies equally to eramesh-template-back and eramesh-template-front.

## Objective and binding decisions

Deliver a reusable, production-capable template, not an individual product. A new product can be generated, configured, built, deployed and used without copying security, UI, billing or infrastructure code from another product.

* Keep AutoMapper and the existing IMapFrom/MapTo/MappingProfile/ProjectTo conventions. Do not migrate to Mapperly. Review the existing AutoMapper advisory suppression and licensing/version compatibility; no new blanket warning suppression. A risk exception is not a permanent fix.
* SQL Server and PostgreSQL are first-class supported database providers. One business/API contract, identical authorization and transactional semantics, independent provider-specific migrations and adapters. Neither may be called complete while the other is failing. No SQLite/in-memory substitution for provider acceptance.
* Preserve the solution/project hierarchy and the Angular feature/shared hierarchy already checked into the repositories. Improve shared primitives before duplicating them in features. No parallel CQRS, HTTP, form, grid, identity, persistence, theme or state framework.
* Product-specific behavior/configuration belongs in product modules, branding/settings or generated product code, never hardcoded in system/shared modules. No appointments, POS or other vertical domain functionality in this template.
* Platform/System, Tenant Workspace and Customer Portal are distinct security/routing scopes. Proposed public platform host + /system administration; tenant subdomain or verified custom host uses /dashboard (no /workspace URL prefix); /portal is reserved for customer-facing functionality; browser API remains same-origin /api. Keep internal code folder names independent of URL paths. Resolve the actual route table before implementing; do not silently break existing clients.
* Browser authentication target: secure BFF cookie, OIDC authorization code + PKCE, CSRF, tenant/host binding. Preserve existing required native/client bearer contracts until deliberate migration; do not call the legacy browser password grant production-ready.
* Direct CI/CD to Coolify is in scope from the early stages. Prove a production-mode deployment on disposable, isolated template validation domains for BOTH providers, with smoke/E2E after deployment. Do not deploy unreviewed PRs to customer production or real tenant data.
* Keep all code, tests, docs and relevant changes together. Follow the repository AGENTS.md; document architecture deviations in an ADR before proceeding.

Owner delivery priority (2026-12-27): first finish F07.02 tenant membership/roles/groups/access, then F07.01/F07.03/F07.04 signup and subscription/order/payment, with their mandatory safety and parity gates. Remaining supporting modules progress when needed; no production readiness claim or waived acceptance.

## Workflow and traceability

Each item is an actionable milestone with stable IDs. Use one or more small PRs per milestone in each relevant repository. Use prefixes F00, F01, etc.; link corresponding frontend/backend PRs and issue/check IDs. A PR body states scope, dependency/compatibility impact, security and provider implications, migrations, tests and rollback. Do not mark a checkbox complete until evidence is recorded against exact commit SHA. A check marked not applicable must include a reason. Do not change generated artifacts by hand; regenerate from source and check drift. Avoid unrelated refactors.

Milestones are ordered by dependency rather than a strict serial queue. F00 gates feature implementation; F01/F02 establish repeatable configuration and provider foundations; start safe deployment plumbing during F00/F01 and deploy when migrations, secrets and health checks are reliable. UI foundation can progress alongside backend contract work. Complete authorization and dual-provider gates before customer-facing release. After every feature increment, update acceptance evidence and run the relevant matrix. A live deployment never replaces CI.

For every feature increment, update the [cross-repo feature matrix](CROSS-REPO-FEATURES.md) and classify UI/API/security impact per AGENTS.md. User-visible capabilities and changed contracts require linked backend/frontend implementation and exact revision evidence. A missing client prerequisite is a tracked blocker, not implicit completion. Provider-only changes can leave the frontend untouched only after verifying the existing client/contract and documenting the reason. Prioritize closing uncovered UI workflows alongside provider work.

## F00 — Baseline, inventory and build hygiene

- [ ] F00.01 Record main commit refs, existing solution/project graph, packages, Angular assets/components/routes, endpoints, permissions, migrations, tests, config keys and external dependencies. Note known defects and legacy compatibility needs.
- [ ] F00.02 Backend: correct case-sensitive paths across .slnx, project references, Dockerfiles and test scripts; include all test projects in solution or an explicitly documented CI command. Remove dead template scaffolding only after proving it is unused.
- [ ] F00.03 Pin supported .NET SDK, coherent EF Core/provider/test package versions and container images; check package compatibility/licensing and transitive dependencies. Keep AutoMapper, validate mapping configuration; remediate or explicitly time-limit known vulnerability exceptions with compensating controls and ADR. No blanket NU1903 suppression as the final state.
- [ ] F00.04 Frontend: pin compatible Angular/Material, Node/npm and TypeScript versions; verify lockfile by clean npm ci. Fix production style/bundle budgets based on measured output (reduce duplication first; document justified adjustments), imports and bootstrap providers (HttpClient, router, shared services), stale CLI smoke tests and missing dependencies.
- [ ] F00.05 Establish repeatable local commands, minimal sample configuration, smoke checks, Linux build, production Angular build, non-watch tests, Docker builds and artifact output. Neither project should require machine-specific paths/credentials in source.
- [ ] F00.06 Add CI workflows: backend restore/build/test and container build; frontend npm ci, build/test and image build; record known pre-existing failures with exact evidence rather than skipping. Inventory both provider test suites; initial regression baseline can be MSSQL until F02 parity lands, but must not be labelled dual-provider ready.
- [ ] F00.07 Establish required PR checks/branch protection with repository owner, PR template, documented review/merge criteria and secret scanning/dependency checks (no real secret in repo). Ensure changes in common code run all affected tests. Add an end-to-end job plan referencing exact backend/frontend revision.
- [ ] F00.08 Audit existing public repos/assets for accidentally committed secrets, private configuration, third-party theme/assets licensing and product-only branding; keep secrets external and remove/revoke if detected, without printing them.

Exit: fresh Linux checkout builds and tests deterministically; workflow runs visible on exact PR heads; Docker build passes or a documented blocking defect is still OPEN. Capture initial check IDs and counts. Do not mark F00 done on a static review.

## F01 — Generic template and configuration

- [ ] F01.01 Define centralized product configuration contract: product key/name, public domain and aliases, API prefix, support/contact, locale/timezone/currency, branding/logo/favicon, feature flags, DB provider, integrations. Distinguish public runtime configuration from secret configuration. Validate mandatory settings and fail fast.
- [ ] F01.02 Eliminate hardcoded Shinera, salon plans, old local paths/UWMS/Identity defaults, product-only images and public copy from shared template; keep reusable landing/signup layouts and move sample/product content to configuration or product features. Maintain lawful asset usage.
- [ ] F01.03 Fix .template.config generation, sourceName/replacements/exclusions, identifiers/namespaces, file case and solution items. Test fresh dotnet new eramesh-sln with an unrelated name in a clean directory, restore/build/test/run; exclude build outputs, secrets, product fixtures and development-only docs as appropriate. Decide if GitHub template flag is needed with repository owner.
- [ ] F01.04 Define frontend template/generation procedure with deterministic project name, product config, assets, runtime API routing and lockfile. Generate two differently branded installations from the same sources; neither leaks original product name, paths or secret values.
- [ ] F01.05 Standardize configuration (local samples, dev, isolated production-mode validation, production); production uses relative /api and /bff with same origin; development proxy/cert setup must mimic this. No localhost in production output. Document compatible release/artifact version pairing between repos.
- [ ] F01.06 Define host normalization, platform/system host policy, workspace subdomain, custom domain model (verification and ownership lifecycle), /portal separation and routing errors (unknown host, unavailable tenant, not-found, access denied). No untrusted X-Tenant headers as authority and no wildcard origin/redirect trust.
- [ ] F01.07 Create developer quickstart, settings reference, generated product smoke test and initial ADRs; document actual code conventions, preserve root AGENTS in generated template or produce equivalent instructions.

Exit: two independently generated sample installations build and start using provided settings, no product-specific contamination; documented interfaces/configuration stable. Real DB smoke proven by F02; both examples exercised on deployment in F08.

## F02 — Provider parity, persistence, migrations and seed

Detailed acceptance: backend docs/DATABASE-PARITY.md.

- [ ] F02.01 Define provider selection (proposed Database:Provider=SqlServer|PostgreSql), validated connection strings, safe production config and compatible provider package versions. Centralize provider registration via existing Infrastructure.Shared/AddBaseInfrastructureServices rather than duplicating configuration inside modules. Inventory all SQL-specific calls.
- [ ] F02.02 Ensure all relevant DbContexts, OpenIddict tables, SQL connection factories, migrations, query filters, audit/domain events and transaction paths work with each provider. Separate provider-specific migrations/snapshots/history and keep schema equivalent; preserve supported existing MSSQL upgrades and prove clean PostgreSQL installs.
- [ ] F02.03 Complete Migrator: migration-only/bootstrap modes, explicit provider selection, dependency ordering, locking/single execution, cancellation, exit codes, readiness, no app-boot schema races, version tracking. Move runtime automatic migration behind reviewed non-production flag; production deploy uses explicit migration job with separate privileges.
- [ ] F02.04 Core Seed (system/master tenant, bootstrap admin or secure activation, registries, roles, permissions, required plans/modules/navigation), Sample Seed (isolated dev/validation only), idempotent and repeatable ordering/IDs/transactions. No known production password or sample fixtures; preserve trusted bootstrap scope; check audited writes without HTTP context; test re-run and partially failed seed.
- [ ] F02.05 Adapt SQL-specific code in BFF atomic store, cleanup, Dapper/raw SQL, locks/concurrency, duplicate key detection, telemetry, Hangfire storage and file-storage persistence. Use infrastructure adapters behind existing interfaces; select actual provider-specific implementation at composition root. Do not silently downgrade safety or features on PostgreSQL.
- [ ] F02.06 Standardize GUID/UTC/date/time/decimal, case/diacritic search and normalization, null ordering, indexes/unique constraints, paging/projection, row count and concurrency semantics across providers. Test LINQ translation, AutoMapper ProjectTo, filtered query safety, tenant filters and server-originated audit.
- [ ] F02.07 Add paired real SQL Server and PostgreSQL integration test jobs. Reuse shared behavioral tests parameterized by provider. Provider-specific SQL tests supplement shared tests. Run clean migrations, supported upgrades, seed repeat, rollback/recovery drills, simultaneous writes, negative tenant/auth flows and deployment smoke.
- [ ] F02.08 Document connection config, provider upgrade policy, backup/restore and migration handling; report exact test and schema versions. Feature tests added subsequently cover BOTH providers wherever storage is exercised.

Exit: BOTH DB jobs green on exact same backend commit; same business contract and security outcome; no provider TODO/skip for mandatory features including BFF/Hangfire. Provider-specific operational details are documented. Do not claim parity from package references.

## F03 — Application/API and shared frontend infrastructure

- [ ] F03.01 Preserve existing custom CQRS IDispatcher/ICommand/IQuery/handlers, module DI, entity/audit abstractions, DbContext interfaces, AutoMapper mapping conventions and PageFilter/PagedList/LookupDto. Standardize cancellation, validation (FluentValidation), typed results, error/ProblemDetails with stable error codes and trace IDs, status codes, duplicate/conflict handling. No parallel mediator/repository architecture unless reviewed.
- [ ] F03.02 Audit namespace/feature placement, mapping/DI discovery and profile configuration. Define create/update mapping allowlist and immutables (id, tenant, ownership, audit/security fields), server-controlled normalization; ProjectTo must remain translatable. Fix mapping and query/paging defects using shared helpers and tests.
- [ ] F03.03 Standardize routing/grouped endpoints, OpenAPI/Scalar metadata and Angular client generation; ensure generated contract and shared BaseService agree on paths, query/filter shapes, nullability, error format; add drift checks. Register every endpoint/resource/UI action in correct registry/policy/seed and test positive/negative paths.
- [ ] F03.04 Frontend: central HttpClient configuration, interceptor(s) for transport/session/CSRF/controlled errors, request cancellation, loader/toast/error patterns, runtime config. No raw fetch/manual bearer or tenant header per feature. Legacy token clients are isolated during migration, not duplicated.
- [ ] F03.05 Strong shared typing for forms, grid/paging/sort/filter models and API DTOs; correct common CRUD method types without breaking existing usage. Agree field names/query semantics; remove mock success paths once real contract verified.
- [ ] F03.06 Create a reference end-to-end CRUD slice (prefer existing Role/Module workflow, not an artificial product module). Demonstrate endpoint -> dispatcher/validator/handler -> mapping/persistence -> OpenAPI -> BaseService -> app-grid/BaseFormComponent/shared controls, permission/seed, logs and tests. Include conflicts, invalid input, no access, paging and update.
- [ ] F03.07 Architecture guardrails: dependency/namespace/reference checks, raw UI duplication and API bypass checks scoped to new/modified code, shared component catalog and PR checklist. Record current legacy debt; exceptions narrow and reviewed with follow-up dates.

Exit: reference slice works using template abstractions on BOTH providers; exact contract tests green; other features can reuse the documented pattern.

## F04 — Auth, IAM, tenancy and access

- [ ] F04.01 Inventory legacy bearer/password grant and current BFF feature flags, session store, OIDC clients, cookies and key management; define native/mobile versus browser contract, explicit transition/compatibility. Never weaken live endpoints to make tests pass.
- [ ] F04.02 Implement/certify BFF session/login/logout/logout-all, authorization code + PKCE, CSRF, rotation/revocation/replay/expiry semantics, host-bound Secure/HttpOnly cookies, persistent protected keyring shared across replicas/restarts, exact issuers/redirect URIs, safe returns, outage fail-closed. Finish provider parity for atomic session state and cleanup.
- [ ] F04.03 Browser: auth state, route guards/match policy, access-denied and session-expired behavior, safe redirect, account-context checking, first-login/password reset and invitation/captcha flows as supported. Tokens must not persist in browser storage in target BFF mode. No client-side guard as sole auth control.
- [ ] F04.04 Tenant resolution using trusted host and live authenticated context; system/master and tenant permission boundaries, cross-tenant read/write policy, scoped queries and write guards, branch membership/selection/access policy; verify in backend and frontend. Validate custom domain lifecycle/ownership before routing/SSL acceptance. Explicit privileged bypasses only in reviewed isolated infrastructure.
- [ ] F04.05 Central feature/resource/permission/menus: reconcile Role, Group, User, ApiResource, UiResource, Permission, Menu and registry state. Ensure parent route + page/action permissions reflect server checks; do not invent alternate access model. Review existing role ownership/tenant membership model before changing schema.
- [ ] F04.06 Real browser and HTTP verification: anonymous -> challenge -> sign-in -> session -> authorization -> logout; cross-host, unknown tenant, unauthorized role/action, session replay and concurrent revoke/renew, multi-instance restarts, invalid CSRF and redirect. BOTH providers, real HTTPS behind proxy.
- [ ] F04.07 Retire legacy browser flow only after all end-to-end gates pass and compatible non-browser clients remain functional. Update documentation and config defaults; do not enable incomplete pilot in production.

Exit: supported identity flows certified and negative tests fail closed on BOTH providers. Frontend navigation is driven by actual effective permissions, but backend is final authority.

## F05 — Design system, shared components and UX

- [ ] F05.01 Inventory existing Angular Material/Trezo-derived tokens, SCSS variables, utilities, layout, font/icon assets and shared components. Preserve the current style; remove dead/demo styling only after visual regression review. Product/tenant branding configurable centrally via tokens, not component hex values.
- [ ] F05.02 Complete shared catalog: Grid, GridColumn/GridQuery/PagedList, cell/header templates, filters, status toggle, pagination/selection, toolbar/actions, empty/loading/error/permission states; BaseFormComponent lifecycle, validation, inputs and uploads, confirmation dialog, breadcrumbs/page header. Missing reusable actions, buttons, cards, dialogs, snackbars, date/time/mask controls should be addressed via shared component or established Material pattern, not raw feature-level implementations.
- [ ] F05.03 Migrate standard screens to shared controls; no feature-specific raw native controls or custom tables duplicating template; semantic layout/form/ng-template wrappers allowed. Build catalog/demo (development-only or guarded) and component tests; improvements must be compatible across consumers.
- [ ] F05.04 Layout: shared responsive header/sidebar/footer; single sidebar toggle in header, mobile navigation, accessibility/focus/keyboard navigation; consistent page spacing, form/row action and feedback patterns, route breadcrumb/back navigation. Avoid unnecessary visual variants.
- [ ] F05.05 Central theme service using existing Signals; light/dark, RTL/LTR, Persian/English translations and date adapter (Jalali display, UTC transport), localized number/currency/status labels, sensible defaults and persistence. No repeated hardcoded direction or colors.
- [ ] F05.06 Visual/useability checks: common login/list/form/detail/confirmation, 360px mobile and representative desktop, fa/en, RTL/LTR, light/dark, long labels, empty/error/loading and disabled states. Keyboard, contrast, not clipped. Test real sessions/permissions and screenshot baseline.

Exit: shared component guide + reference screens; no new bypass of shared component architecture; visual and functional regressions pass.

## F06 — System administration workflows

- [ ] F06.01 Complete actual routes, guards, forms, lists, CRUD/lookup, state changes, detail navigation and confirmation for users, roles, groups, modules, resource/API/UI permissions plus menu/category management. Eliminate placeholder role form and unfinished tenant detail pages; register every page/action/endpoint in seed/registry.
- [ ] F06.02 Admin lifecycle: create/pending/activate/first-login, roles/group memberships and permission grants/revokes, audit, access checks. Test system vs tenant scope, least privilege and self/last-admin safety.
- [ ] F06.03 Tenant administration: list/detail/general settings, users/groups/roles/permissions, status, custom domain configuration and monitoring. Respect Tenant isolation and authorization on every read/write; no unreviewed master overrides.
- [ ] F06.04 Control Tower: dashboard, health and request tracing, search by trace ID, sanitized request/response and SQL timings, metrics/logs with authorization, retention and privacy; no secrets, tokens, credentials or sensitive raw payloads in logs. Tempo integration optional/configurable but supported feature verified.
- [ ] F06.05 Reconcile enabled pages and backend feature registry with menu trees and access policies. No dead route or stale group menu. Exercise list/filter/create/edit/delete/reject on BOTH providers and real browser path.
- [ ] F06.06 Add e2e scenarios using actual API + database, not mocked UI, for system admin and restricted role; verify seed reruns and menu visibility.

Exit: usable system administration from clean deployment, no placeholders for promised features, test evidence on both provider installations.

## F07 — Tenant workspace, subscriptions, onboarding and supporting modules

- [ ] F07.01 Complete real public signup validated against published plan catalog: slug/custom domain restrictions, Owner + Tenant + BusinessProfile + Main Branch, consent/captcha, duplicate/idempotency and transaction rollback. Align request/response with backend; remove mock checkout success; no browser price or payment trust.
- [ ] F07.02 Application workspace route (without /workspace in URL), dashboard and navigation, member/role/group/branch lifecycle, tenant profile/settings, permission/seed alignment; separate /portal shell and scope. No product-specific appointment/POS use cases here.
- [ ] F07.03 Complete reusable published plan/version/catalog, module/feature entitlements, limits/quota, discount/coupon validation, pending orders, invoice/payment records and subscription activation/expiration. Confirm existing commercial entities and state transitions before extending.
- [ ] F07.04 MVP payment code/manual externally confirmed payment: fixed amount and status, intended order binding, validity, one-time redemption, server-derived amount, idempotency, audit, authorized activation, retry/duplicate prevention. Reconcile with existing coupon and external attestation; do not conflate discount and payment. Gateway integration out of scope unless explicitly requested.
- [ ] F07.05 FileStorage: shared upload/preview lifecycle, validation(size/type), tenant authorization, safe processing/temp cleanup, image/video/FFmpeg runtime dependencies, storage config and Hangfire retry/restart behavior; verify both DB providers. Object storage/notification extensions use existing module boundary; only implement needed stable MVP.
- [ ] F07.06 Complete full onboarding E2E: publish plan -> signup -> DNS/host access -> authenticate -> order -> code/authorized settlement -> license -> workspace features -> limits -> expiration/revocation. Use synthetic data, concurrency and negative cases, BOTH providers.

Exit: a new tenant can register, be activated and manage a workspace end-to-end without product code, on both provider deployments. Product-specific frontend content is configuration, not hardcoded.

## F08 — Coolify continuous delivery and production-mode acceptance

Detailed process: docs/DEPLOYMENT-AND-ACCEPTANCE.md, starting in F00/F01.

- [ ] F08.01 Reuse existing organization DevOps workflow conventions if available and compatible; choose versioning and immutable images pinned by commit/digest, separate front/back/Migrator images, build once and promote same artifacts. No secrets in Docker layers or build args.
- [ ] F08.02 Add production images (minimal/non-root where supported), Angular SPA fallback and same-origin /api and /bff proxy; forwarded headers trusted only from intended proxy, correct HTTPS/host, no arbitrary open CORS. Config at deployment/runtime, persistent data volumes where required.
- [ ] F08.03 Provision isolated Coolify validation resources, named provider configurations and dedicated HTTPS test domains; no customer databases/credentials, manual setup only if API permission/access unavailable. DB and backend internal network, front/gateway only public. Resource sizing, backups/readiness and credentials as runbook.
- [ ] F08.04 GitHub Actions: required PR checks with no production deployment secrets; on approved main release publish immutable images to existing registry; authorized deployment via Coolify supported API/webhook after CI, poll/read actual deployment status and verify running revision. No double auto-deploy path.
- [ ] F08.05 Migration job per environment/provider before switching traffic; backup/restore and safe upgrade/rollback policy; app readiness and smoke. DB migrations must be compatible with rollback or have documented recovery gate. Deployment failure blocks promotion; do not auto-destruct database.
- [ ] F08.06 Cross-repo deployment tests on real HTTPS URLs in production configuration, BOTH providers. Use E2E scenarios of F04/F06/F07 plus health, startup, 404 SPA, static asset, trace, uploads, reboot/session continuity, backup/restore and rollback drill; record exact image digests, commit refs and run IDs.
- [ ] F08.07 Establish resource status, log/alert and retention visibility, secure registry access and HTTPS renewal/verified custom domain; tune performance with measured baseline. Confirm pre-production validation does not use customer data or real payments.
- [ ] F08.08 Document operational handoff, deployment failure handling/manual recovery, external setup and env variable checklist. Owner approval required before customer production promotion.

Exit: green CI, deployed exact revision on both isolated real HTTPS environments, green synthetic browser/HTTP smoke and documented restore/rollback drill. Production-mode validation is not a claim of production customer readiness until owner approves exposure and operational gates.

## F09 — Release and template reuse

- [ ] F09.01 Complete all prior exit criteria and cross-repo compatibility matrix; review remaining vulnerability/licensing, secrets, auth/tenancy, database and UI accessibility risks.
- [ ] F09.02 Generate fresh product from template, build and deploy it using documented procedure on both supported DBs; configure branding/hostname and prove core workflows without modifications to system/shared implementation.
- [ ] F09.03 Tag compatible backend/frontend release (target 1.0.0 only after all mandatory requirements), release notes, exact supported versions and configuration/migration changes.
- [ ] F09.04 Record regression and E2E evidence, deployment/backup/restore/rollback proof and known non-blocking limitations. Review with owner before enabling live users.
- [ ] F09.05 Keep roadmap/checklists current; backport reusable fixes into template, not copy/paste from every product. Preserve product-specific data and avoid forcing destructive upgrades.

## Global Definition of Done

A feature is done only when it uses existing template architecture, public contract, shared UI and registry; relevant validation, permissions, seed, migrations and docs are included; automated checks are green on exact revision; both providers match behavior when persistence is involved; real UI flow is exercised when browser-visible; deployment smoke is green for deployable milestones; all blockers are resolved or explicitly accepted by the owner (security, tenant isolation, data loss and mandatory provider parity may not be waived as release-complete).

Mandatory final verification: build/test output, path/file/route coverage, API compatibility, migration/seed re-run, provider matrix, security negative tests, UI parity, CI/deployment evidence, no secret or product-specific behavior in shared core. Run counts and commit SHAs must be recorded, not invented.

Not in initial scope: product-specific salon/POS modules, new global state framework, unnecessary distributed services, multi-gateway payments, SSR, speculative notification platform. Extend only as needed through template module boundaries.
