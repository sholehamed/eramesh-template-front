# EraMesh Angular component and feature development contract

Status: required conventions. Follow the actual checked-in component selectors/inputs/outputs/interfaces and the inspected neighboring feature. The examples below describe the current patterns and target standard; do not assume future components exist before implementation.

## Baseline and architecture

At template-front main 5e2b3919: Angular 22 standalone, Angular Material, features/public, features/system, features/app (empty workspace route), shared/components, directives, services, guards, layouts, pages and util. Shared grid and reactive form controls exist. Some system pages are placeholders, public signup uses mock, app.config lacks HttpClient registration, auth still uses browser-stored tokens and password grant. These are roadmap gaps. Do not copy reference code from another repo blindly (older examples use src/app/modules or shared/util for services). Use current features/ and shared/services/ paths.

- One component system; one form lifecycle; one grid and query model; central API/session/tenant/config; one theme/layout/date mechanism. Standalone and lazy loading. Preserve established styling and state; use signals for local UI, RxJS for HTTP, no speculative global store.
- Feature-specific UI composes reusable primitives. If functionality is missing, inspect actual shared APIs, extend compatibly or add a shared primitive once, add tests/catalog/example and migrate related usages when in scope. Use existing Material as primitive within the shared component where appropriate, not a second control framework. Review blast radius and avoid broad unrelated UI rewrites.
- No raw native feature UI fields/tables/custom buttons-as-controls replacing shared components; no handcrafted repeated pagination/filter/action menu/dialog/toast. Semantic markup is allowed: form, div, section, label for accessibility where appropriate, ng-template and sensible layout wrappers. Existing Material button/card/menu pattern is transitional allowed only if no corresponding shared primitive is available, not for duplicating a control already present. F05 centralizes repeated action/layout patterns. Do not use raw native button without prescribed Material or shared styling. Existing markup violations are tracked debt, not precedent.
- No hardcoded brand/direction/colors in shared features. Use design tokens, utility classes, central branding configuration, translations. Preserve current Trezo-derived stylesheet/Material behavior while improving it; do not make a proprietary template clone or include unlicensed assets. Verify theme assets are authorized.

## Shared component inventory and reuse rule

Inspect actual exports in src/app/shared/components/form-components.ts and grid-components.ts, actual selectors and inputs rather than guessing.

| Need | Use existing |
|---|---|
| Page heading, navigation | PageHeaderComponent (app-page-header), breadcrumb; route data.breadcrumb |
| List table | GridComponent (app-grid), GridColumn, GridQuery, PagedList and queryChange, selection/actions |
| Column filter | GridHeaderFilterTemplateDirective, TextFilterComponent, SelectFilterComponent |
| Cell formatting | GridCellTemplateDirective; CellToggleComponent for state flips |
| Standard form | BaseFormComponent, Reactive Forms, form/back/backUrl/hasPendingChanges/canDeactivate, unsavedChangesGuard from can-deactivate.guard.ts |
| Text/password/email/number | CustomInputComponent (app-custom-input); validationErrors/controlName |
| Boolean state | CustomToggleComponent (app-custom-toggle) |
| Select / lookup | CustomSelectComponent (app-custom-select) with approved lookup contract |
| Checkbox / radio / textarea | CustomCheckboxComponent, CustomRadioComponent, CustomTextareaComponent; inspect existing selectors |
| Avatar/media | AvatarUploadComponent, FileService/upload.service.ts; scoped upload/preview |
| Group choice | ChipsGroupAutocompleteComponent (verify selector) |
| Confirmation | ConfirmDialogComponent/shared dialog pattern |
| CAPTCHA | existing share-captcha/CaptchaComponent; do not invent security flow |
| Dashboard | CountWidgetComponent and existing layout/widgets; verify export/props |
| Catalog pricing card / draft preview | PlanCardComponent (app-plan-card), shared token-based presentation; checkoutEnabled defaults to false and is enabled explicitly on the public landing only |
| Layout | PanelLayoutComponent, header/sidebar/footer/customizer; PublicLayoutComponent for public scope |
| Theme and direction | CustomizerSettingsService Signals; SCSS token/variable utilities |
| Persian/Jalali calendar | JalaliDateAdapter and existing date libraries; shared date/time component to be completed if needed |
| CRUD transport | BaseService in shared/services, existing auth/tenant services/interceptor infrastructure |

Missing shared capabilities found during an implementation should be proposed in shared/components (e.g. standard action buttons/form actions, common dialogs, feedback states, date/time/mask) using existing styling and contracts; add to relevant barrel, demo/catalog and tests. Do not introduce every speculative component before a real requirement. Do not bypass Grid/Form with native HTML because implementation feels faster.

## Feature structure

For ordinary system CRUD, follow the neighboring feature, e.g.:

    src/app/features/system/<feature>/
      <features>.routes.ts
      <features>.service.ts
      <feature>-list/
        <feature>-list.component.ts
        <feature>-list.component.html
        <feature>-list.component.scss
      <feature>-form/
        <feature>-form.component.ts
        <feature>-form.component.html
        <feature>-form.component.scss
      [feature-specific shared model or behavior/tests]

For tenant/panel functions use the proper workspace feature under features/app/ (or reviewed existing scope); not the system area. Portal under separate scope /portal. Public home/start remain public and use reusable layout. Do not put product features in shared/ and do not duplicate app shells per product.

- Lazy load children/components, add breadcrumb metadata, param names match component inputs and withComponentInputBinding, guard create/edit dirty forms with unsavedChangesGuard. Separate list/detail/create/edit where appropriate; clear back action, no accidental nesting or duplicate views. Keep route path compatible unless deliberate migration.
- Add parent router registration, effective access/permission registration and menu as appropriate on backend registry/core seed. Do not hardcode a second menu. Route guards are UX/access defense but backend always checks authorization for reads/writes. Handle unknown tenant, forbidden/404 and session loss. Refresh access based on server policy; stale client claims cannot authorize writes.

## Service and API contract

- Standard CRUD service extends BaseService when actual operations fit; constructor base path matches endpoint exactly. Current methods pagedList(query), ChildpagedList(parentId, query), create(form), update(id, form), getById(id), changeState(id); inspect current overloads and types.
- Use typed request/result models (GridQuery/PagedList/DTO), keep query/filter/sort keys aligned with backend PageFilter and mapping. Verify camelCase, nullability, id route parameter, error code/status response; never invent field names. Existing Scalar Angular generator and actual OpenAPI schema are contract source. Regenerate generated clients when contract changes; no hand edit generated code. Integrate with BaseService/shared transport, not parallel HTTP layer.
- Feature-specific methods for operations not covered by BaseService (e.g. permissions tree, publish or activation); use central HTTP, no raw fetch or direct per-component service calls to unapproved URLs, no manual bearer/Tenant headers. Add shared transport/interceptors during F03/F04 where absent. Auth/session/CSRF centralized and verified against actual backend. Use relative /api for deployed app, /bff for session endpoints, local proxy matching production behavior.
- Do not store sensitive auth tokens, passwords or sensitive payloads in browser storage/logs. Current token storage is legacy and must be migrated deliberately. Browser user/tenant context from verified backend. No client-only price, subscription or permission authority. No fake production success; mock only isolated demo/test paths and label as such.
- Standard error handling for pending/disabled, network/validation/conflict/forbidden, 401 session recovery, empty and success; no bare console-only errors for user-facing action. Do not duplicate toast, busy/spinner or retry logic across feature pages. Avoid duplicate submission, teardown subscriptions correctly.

## List pattern

Use the existing Role/Module/User list as reference, preserving existing style:
- typed columns and signal<PagedList ...> or surrounding established pattern; call service.pagedList from (queryChange). Preserve pageNumber/totalPages/totalCount/data contract; use query-driven refresh after writes.
- app-page-header + app-grid with [columns], [data], action/selection flags as necessary.
- use ng-template gridHeaderFilterTemplate with shared filters and actual grid reference; gridCellTemplate for custom status/format. Use shared row action slots/HeaderActions and approved Material pattern until a shared action primitive exists. Confirm destructive actions through shared ConfirmDialogComponent, check permission/disabled/pending state, handle backend failure, refresh list after success.
- Don't create own native table/client-only filter on paged results, paging math, toggle input or filter markup; extend grid if necessary. Be mindful of server-side filter logic and stable paging on both providers.

## Form pattern

- Extend BaseFormComponent for standard create/edit. FormGroup/FormControl/Validators with typed fields; route/id loads edit data; map actual DTO; avoid duplicating forms. Provide backUrl/back(), isSaving/dirty-state guard and correct submit/cancel events.
- Use form-components.ts exports (actual shared inputs, select/toggle/etc.) with controlName/formControlName as defined in their APIs. Validation in controls and localized feedback via shared API; server errors shown centrally and field errors when supported. Use shared media upload/confirm/captcha rather than native raw controls. Keep field ids/labels accessible and prevent unintended autofill per existing directive only where appropriate.
- Set saving state, guard duplicate submit, send allowed payload (no user-controlled role/tenant/id/audit spoofing), navigate on actual success only, preserve dirty state on error, cleanup on destroy. Use existing form/button style and shared layout tokens, no visual one-offs.
- For specialized multistep signup or permission tree, reuse same underlying primitives/lifecycle as much as possible and document justified domain-specific structures. Do not force BaseFormComponent where incompatible, but do not reinvent generic forms.

## Shared UX acceptance

Before closing a feature, verify:
- Existing layout, spacing, header and breadcrumbs; one header-controlled sidebar toggle; mobile access and back navigation.
- Persian and English text/validation/long labels; RTL and LTR, neutral CSS logical properties; light and dark palette tokens including overlay/dialog colors, brand runtime config.
- Jalali presentation via existing adapter/date components, localized numbers/currency; backend transport stays UTC with invariant numeric values, no culture string ambiguity.
- 360px mobile, representative desktop width, overflow handling, keyboard/tab/focus/contrast, empty/loading/error/delayed responses, disabled/forbidden/offline states and no unintended horizontal scrolling. No control that looks active but has no handler.
- Shared inputs and grid regressions, contract/mock unit tests where appropriate and real API browser test for completed feature on both provider deployments. Verify actual returned data and server permission denials, not just component renders.
- Tests: package.json scripts npm ci, npm run build, npm run test using appropriate non-watch option after checking supported CLI; actual pinned toolchain in CI. Playwright real browser planned cross-repo. Capture screenshots and test evidence on exact revision; never claim unrun checks pass.
- Update shared component catalog and examples when shared API changes; preserve selectors/inputs/outputs and related consumers or provide migration note.

## PR architecture review

For each new page, reviewer verifies imports/route shape, service/DTO, primitive reuse list, permission registry and seed, responsive/theme/locale coverage, actual E2E and error states. Introduce a raw-primitive/parallel HTTP check for changed feature code in F03/F05 with allowlist only for reviewed shared Material/layout cases or actual framework-required markup. Initial legacy debt should be tracked, not suppressed globally or used as excuse to introduce more violations. Document any approved exception with reason and replacement plan.

Reference patterns in this repository: features/system/role/role-list and features/system/tenants/tenant-form for current grid/form usage; shared/components/base-form.component.ts, grid-component and form/grid barrels for contracts. Verify referents before copying; existing pages are not automatically correct or fully implemented.


## Full-stack feature parity gate

The [cross-repo feature matrix](CROSS-REPO-FEATURES.md) tracks actual client coverage against backend. Newly visible or contract/security-impacting features require shared-control UI, source-owned API contract, guard/registry and linked PR/tests. Internal-only changes do not need cosmetic UI edits when the existing client has been inspected. Missing Workspace/BFF prerequisites are open blockers, not completed features. Public invitation activation intentionally uses a specialized auth form with existing CustomInputComponent and reactive forms, not CRUD BaseFormComponent; its transient secret must never be persisted or added to router state. New shared autocomplete input is additive and optional for existing consumers.


## Tenant Workspace browser boundary

Use TenantWorkspaceService and BffBrowserSessionService for tenant browser pages, not legacy AuthService bearer state. The shell reads context from the host-bound BFF session and uses the existing /api/tenant/workspace contracts. Treat navigation as presentation and UI access as advisory; the server must enforce every read/write. Add each implemented route explicitly to the mounted projection and the corresponding PAGE guard/ACTION checks using the backend key, never trust query or cached tenant IDs. For mutations bootstrap CSRF on the same origin and use the Angular XSRF integration. Use the existing PanelLayout with tenant scope, SidebarMenuItem, PageHeader, shared grid/forms, and a single header toggle. Do not display placeholder subscription status as an active plan. The identity continuation is narrowly scoped to the local authorize endpoint; a restricted first-login result must never resume it. The Tenant restricted step in SignIn uses shared password controls with new-password autocomplete, a proof only in component memory, fresh identity-host CSRF and the existing completion contract; it clears secrets after response/cancel/destroy and requires a fresh normal sign-in. Do not copy proof to URLs/storage or use legacy bearer login to bypass it. System legacy auth remains separate until migrated and tested. See the matrix for remaining provider and live browser gates.
