# AGENTS.md — EraMesh Template

These instructions govern all work in this repository. Read them before edits and read the nearest scoped instructions if present. The user's explicit decisions supersede outdated examples. Inspect the actual current code; the roadmap describes the target, not already implemented status.

## Required reading and workflow

1. Read [stabilization roadmap](docs/TEMPLATE-ROADMAP.md), [delivery/acceptance](docs/DEPLOYMENT-AND-ACCEPTANCE.md), and the repository-specific guide below. Locate existing implementation, related tests and shared abstractions before making a change. Check current corresponding backend/frontend API contract.
2. Identify milestone/feature ID, relevant files, authorization and tenant scope, dependencies, storage/provider impact, UI/API impact, migration/seed/registry and verification. Reuse existing architecture. No unrelated cleanup or speculative abstractions.
3. Keep changes in the correct module/layer. If a capability is missing from shared core, improve that core compatibly and test it, rather than duplicating it within features. If the existing architecture cannot support the feature, document the gap and proposed narrow deviation in an ADR and obtain owner agreement before adding a parallel framework.
4. Production-quality behavior, no mock success or placeholder as completed feature; negative/error/empty/concurrency cases where applicable. Maintain existing behavior unless changing it is part of the task. Avoid unsupported assumptions.
5. Every new page, action and API with permissions must be registered in the existing centralized feature/resource/permission/menu registry and core seed mechanism when applicable. It must not be possible to grant an unauthorized action merely because a UI element is hidden. Server is authoritative.
6. Use a focused branch/PR, link related PRs in both template repos, review exact-head checks. Run reusable tests and relevant provider/browser suite; do not merge on failing or missing required checks. Record actual test commands/results, SHA, run URLs and limitations. Update roadmap/checklist only with evidence, not estimates.
7. No secrets, known production passwords, actual user data, private endpoint IDs or tokens in public repo, generated artifact, logs or issue. Never weaken validation, authorization, tenant scope, CSRF or encryption to pass tests. Do not remove tests or suppress warnings just to get green. No automatic changes to customer production; approved releases only.
8. Treat the two DB providers (SQL Server and PostgreSQL) as first class, same user/API behavior. Coordinate related work; storage changes must be certified on both. Initial baseline may explicitly record existing gaps, never mislabel them as completed support.
9. AutoMapper remains the sole standard object mapping approach. Do not introduce/migrate to Mapperly. Review dependency advisories/licensing and do not add blanket suppressions.
10. Product-independent: shared system modules and UI infrastructure work for Shinera, Dinera and other products; product branding, names/domains, and commercial content are configuration. No product business modules inside the template. The same-origin API contract is /api, BFF /bff; no /workspace prefix in tenant-facing routes, /portal for customer scope, /system for platform admin. Verify host/auth policy server-side.

## Frontend requirements

Read [component and feature guide](docs/FRONTEND-CONVENTIONS.md) before any frontend task.

### Architecture and conventions

- Keep Angular 22 standalone, Angular Material and existing Signals/RxJS style, features/{public,system,app} and shared/{components,services,directives,guards,layouts,pages,util}. Add portal only at proper scope; preserve lazy routes and existing path structure. Do not introduce new Angular module paradigm, UI library, state manager, grid/forms/HTTP framework or date library.
- Shared components FIRST, mandatory: GridComponent + GridQuery/GridColumn/PagedList for standard lists, PageHeaderComponent/breadcrumb, GridCellTemplateDirective/GridHeaderFilterTemplateDirective, TextFilterComponent/SelectFilterComponent and CellToggleComponent; BaseFormComponent + Reactive Forms + existing custom inputs, select, toggle, checkbox, radio, textarea, avatar upload, group autocomplete and confirmation. Reuse actual exports from form-components.ts/grid-components.ts and verify selectors/Input/Output. Use existing layout and single shared header/sidebar toggle.
- Do NOT write raw feature-level input/select/textarea/checkbox/radio/switch, native table, handcrafted pagination, ad hoc dialog/toast, raw controls duplicating shared component or custom CSS UI when template provides equivalents. Native form/div/section/ng-template semantic and layout markup is fine; it is not a license to hand-build UI. Use approved existing Material patterns for actions/layout only where no shared counterpart exists; for repeated/missing primitive add/extend it in shared/components with tests, then consume it from feature. No new one-off visual control. Do not silently replace shared components with mat-form-field + native input or raw HTML as shortcut.
- Standard CRUD service extends BaseService when operations fit; inherited pagedList/ChildpagedList/create/update/getById/changeState and current contract. Feature-specific methods only for missing operations, typed DTOs/generated clients where approved. No duplicate CRUD service, raw fetch, per-component HttpClient or hand-set auth/tenant headers. Central HTTP/session/CSRF/interceptor/config and error strategy. Use exact backend route/status/shape; mock allowed only isolated development/test, not successful deployed feature.
- Standard list and create/edit use existing feature folder/list/form/routes/service pattern. Use signal view state where appropriate, observables for HTTP, correct unsubscribe/cancellation, shared loading/empty/error state. Forms: BaseFormComponent, same create/edit component, dirty-state guard, back() and proper validation; no hardcoded parallel submit/navigation lifecycle. Preserve exact grid data shape and queryChange/filter/action contract.
- Lazy load routes with breadcrumb, use current param input conventions and unsavedChangesGuard, proper auth and permission guards; menu/navigation from registered UI resources and effective access. Do not hardcode menu links or use UI-only authorization as a substitute for backend security. Separate platform/system, tenant and portal layouts/sessions; unknown host or forbidden action must fail safely.
- Keep existing theme service and SCSS tokens/utility classes, central runtime product/tenant branding. No fixed colors, fonts, direction or per-page duplicated CSS when tokens exist. Persian/English translations and RTL/LTR, dark/light, responsive mobile and desktop, Jalali date adapter for display with UTC API semantics. Check focus/keyboard, feedback, long labels and horizontal overflow. Reuse icon library; do not add a competing theme.
- Browser session target BFF with no long-lived tokens in localStorage. Current legacy token code may be migrated only with backend contract and real auth tests; never expose tokens or trust X-Tenant header values for security; no production API at localhost.
- Keep visual/contract tests for reused controls, lists/forms and permissions. Inspect nearby existing pages; repair common defects in shared rather than replicate them. Existing legacy raw markup is debt to migrate in F05, not precedent for new features.

### Frontend completion checklist

- [ ] Under correct feature, lazy routes and breadcrumb; shared layout + auth/permission/unsaved guard.
- [ ] All appropriate UI controls are shared components; no duplicate raw HTML/form/table/paginator. If shared primitive needed, implemented once and tested/cataloged.
- [ ] BaseService / typed generated API contract reused; no HTTP/auth/tenant/price logic in feature component.
- [ ] Real API interaction with proper loading/empty/error/validation/success/forbidden handling; no mocks in production.
- [ ] System/tenant/portal scopes, menu/permission/seed/registry synchronized with backend.
- [ ] Responsive fa/en, RTL/LTR, dark/light, Jalali/date/number and accessible interactions checked on representative viewport.
- [ ] npm ci, production build and actual non-watch tests on pinned npm/Node, relevant shared/E2E tests and both backend provider deployments for cross-repo flows. Report unrun checks as NOT RUN.
- [ ] CI exact revision, evidence, docs and compatibility updates; no unrelated UI rework.

Maintain this file and roadmap when reviewed decisions change. For shared roadmap/deployment changes keep the corresponding docs in eramesh-template-back synchronized in a linked PR.
