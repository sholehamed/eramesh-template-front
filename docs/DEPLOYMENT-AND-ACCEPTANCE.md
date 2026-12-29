# Delivery and real-domain production-mode acceptance

Status: plan, not an installed Coolify integration. Follow AGENTS.md and TEMPLATE-ROADMAP.md. Do not copy real server identifiers, domains, tokens, credentials or private infrastructure details into these public repositories. Example names below are placeholders; the owner selects real domains and grants limited access separately.

## Delivery model

Use the existing EraMesh registry/DevOps conventions when verified; no second incompatible pipeline. Build once from a verified commit; tag by immutable commit/release version and retain digest. Keep backend, frontend and migrator release compatibility as a manifest (both commits/digests, schema/migration compatibility, config contract version). Promote the exact artifacts, not rebuilt equivalents. Do not deploy from arbitrary PR heads with customer credentials.

1. Pull request: install locked versions, restore/build/test, lint or architectural checks, dependency/security review, both real DB integration jobs where relevant, build container images and contract checks. Frontend and backend run separately and required cross-repo integration pairs exact revisions. Use ephemeral CI DBs; no access to live data.
2. Merge to approved main: run required checks for merged revision; resolve both repository revisions, publish immutable image(s) to authorized registry; verify image digest and record provenance. PR builds can publish only to separately approved isolated registry scope, never customer release tags.
3. Deploy approved manifest to isolated production-mode validation. Use Coolify API or authenticated deployment webhook supported by the installed version, with minimal authorized scope. Validate resource mapping and credential permissions before automation. Do not assume the API URL or IDs; verify against current installation. The chosen workflow must not race another auto-deploy webhook.
4. Poll actual deployment status and verify running revision from non-sensitive version metadata. Migration job and readiness must pass; a webhook 2xx is NOT deployment success.
5. Probe both public HTTPS validation domains, run synthetic E2E suite, record artifacts and deployment evidence. On failure mark run failed, stop promotion, diagnose and apply safe rollback/recovery.
6. Customer production promotion: manual approval/release policy, exact known-good artifacts, backup/compatible migration, health + smoke, monitored rollout. No automatic customer promotion merely because template-validation passed.

Proposed GitHub check families (choose exact workflow file/job names during F00, align with existing DevOps):
- back-build-test; back-db-sqlserver; back-db-postgresql; back-image-build; api-contract
- front-build-test; front-image-build; ui-contract
- cross-repo_e2e_sqlserver; cross-repo_e2e_postgresql
- deploy-validation-sqlserver; deploy-validation-postgresql; deployed-smoke-{provider}
- publish/promote only on permitted events. Require CI checks before merge; deployment checks gate release/promotion, not untrusted PR execution. Keep workflow/version definitions in repo; share reusable workflow templates through authorized DevOps repository if available.

## Environment topology

Desired logical layout (not existing resources):
- Local developer: single gateway or Angular dev proxy, same relative API/BFF paths, disposable DB/provider or local container; HTTPS for cookie tests.
- CI: temporary SQL Server and PostgreSQL services with independent DB names and test data; run real DB tests on clean state/supported upgrade fixtures.
- SQL Server validation: dedicated frontend/gateway, API/Migrator, SQL Server, provider-specific job/session storage (may share engine only with designed isolation), durable storage/keyring where required; synthetic tenant(s); real TLS host and test wildcard or delegated tenant hosts.
- PostgreSQL validation: same functionality, independent deployment configuration/container/network/database/keyring and unique base host; no cross-provider shared session/tenant data.
- Production: separately approved application/domain. No clone from live data to validation; resource isolation and quotas. If current VPS capacity is insufficient to run both stacks concurrently, use sequential test windows or additional resources; both must be tested with production mode before release.

Public entrypoint is frontend or reverse proxy. Backend and databases only reachable where required via private network. On each host:
- / serves SPA; non-asset SPA routes fall back to index.html, but /api and /bff must NOT fall back to SPA.
- /api and /bff route to correct backend with correct trusted host/proto and HTTPS forwarding. Do not rewrite cookie domain or trust incoming arbitrary forwarded headers. Restrict trusted proxy/network, validate allowed hosts/tenant ownership and TLS.
- /system for platform admins, tenant dashboard at root-level routes, /portal for end customers. Require backend authorization as well as client routes.
- DNS wildcard/custom domains require owner-approved provisioning; prove unknown host is denied, valid tenant host resolves, verified domain can be removed and re-bound under explicit lifecycle. Avoid route collisions with reserved prefixes. OIDC issuer/callback and host-bound cookies must be configured for each deployment; do not broaden cookie scope to compensate.
- Readiness and liveness are separate; readiness includes essential dependencies/schema version and does not expose internal config. Provide non-sensitive revision info. Health checks must not modify data. Termination and retries must be safe.

## Configuration and secrets checklist

- [ ] Product key, base host(s), allowed origins/hosts, public frontend config/branding, DB provider and non-secret settings; validate at startup with readable redacted errors.
- [ ] Secret-managed connection strings, separate migration/runtime users, least privilege and password rotation, restricted DB ingress; do not concatenate untrusted config into commands or log connection strings.
- [ ] BFF/OIDC client secret, allowed redirect/logout return paths, cookie policies, signing/encryption certs and protected durable Data Protection keyring per environment, including shared replicas/restart. Native legacy flows only if expressly required.
- [ ] Registry credential and deployment token scoped to correct resources; store in approved GitHub environment secret or Coolify secret store, not source, CLI history, build artifact, docs or issue. Redact logs, disallow deployment secrets on fork/untrusted PRs; rotate if exposed.
- [ ] Background job/session stores, file/object storage and FFmpeg dependencies, volumes/limits, mail/captcha as configured; no external email/payment delivery for synthetic tests.
- [ ] Observability endpoints/keys, trace log redaction, retention and authorization, backup schedules and restore procedure.
- [ ] TLS, certificate lifecycle, proxy limits/timeouts, health/liveness/readiness probes, disk/CPU/RAM budgets, alerts, backups and known maintenance window.
- [ ] Record app resource mappings and domains in private operational settings (public docs only placeholders). Confirm owner access and approval before any changes to real infra or production domains.

## Migration, deployment and rollback

1. Confirm exact compatible artifact pair and target provider; take tested backup or snapshot according to DB policy. Validate disk/capacity, migrations from deployed version, backup availability, and compatibility with outgoing image.
2. Run only the matching provider's Migrator image/job. Acquire scoped migration lock/single job; apply migrations in module order, run Core Seed if needed, verify schema and seed. Fail with nonzero exit; never start application onto unknown schema. No Sample Seed in customer environment.
3. Deploy API and frontend/gateway using known immutable digests; preserve persistent keys/storage. Keep prior known-good manifest and config version without secret values.
4. Confirm readiness then synthetic smoke and browser E2E. If migration fails, stop and investigate; do not roll back by deleting tables or blindly applying down migration.
5. If application deployment/smoke fails: pause promotion, retain sanitized logs/evidence, rollback image/config only if schema is compatible. For incompatible schema, follow approved forward fix/restore maintenance plan; do not restore over real writes without owner authorization and recovery analysis. Verify rollback health and smoke. Document last-known-good retention and manual Coolify recovery.
6. Prove with an isolated failure/rollback drill and backup restore into a NEW disposable database on each provider. Never use live customer DB as test target.

## Deployed acceptance matrix (exact versions and HTTPS)

All mandatory scenarios must pass on both provider installations with exact same backend/frontend feature contract. During staged milestones run the applicable subset; final F08/F09 requires all relevant features. Every test uses synthetic accounts/tenants, repeatable cleanup and safe isolated resources.

| Scenario | Expected check/evidence |
|---|---|
| Infrastructure | TLS certificate valid; version/digest match release; liveness/readiness; no DB public port; SPA deep links refresh; API/BFF never serve HTML fallback |
| Migrations/seed | Clean install, supported upgrade, rerun does not duplicate, startup after restart, migration failure blocks readiness |
| System admin auth | anonymous redirect/challenge, CAPTCHA/first login where enabled, verified session, /system access, session refresh/logout |
| Tenant identity | two distinct synthetic tenants and account scopes, host selection, branch permission, unknown/cross-tenant host/ID denied |
| BFF security | no browser token persistence; cookie flags and host binding, CSRF/unsafe requests, refresh/revocation/replay, multi-instance or restart continuity, safe redirect, wrong issuer denied |
| System CRUD | users/roles/groups/resources/permissions/modules/menus/tenant settings; grid/page/filter/edit and forbidden action; DB audit and registry matching |
| Tenant workspace | owner/member/role/branch CRUD and navigation, access restrictions, permission changes/session refresh, /portal separation |
| Onboarding/billing | published plan, signup/captcha/duplicate slug, default Main Branch, pending order/payment code/authorized activation, limits/expiry, duplicate/redeem race, no real payment |
| FileStorage/jobs | upload/preview, authorized retrieval/denied access, processing/retry/cleanup and restart, trace IDs |
| UI | fa/en, RTL/LTR, light/dark, mobile/desktop, long labels, keyboard/focus, no clipping; use shared controls; error/loading/empty |
| Observability | trace ID correlation, controlled logs/SQL timing, no secret/PII leak, secured dashboard |
| Operational drill | backup->restore to isolated DB, safe rollback or forward fix, deployment timeout/failure detection, health and smoke on recovered revision |

Use existing browser/HTTP harnesses where viable, extend them rather than introduce a second testing framework. Run backend real DB tests via xUnit and browser journeys via the chosen existing Playwright tooling; no mock-only substitute. Capture evidence per provider: CI run URLs, test counts, test result artifacts, expected/observed revision, deployment resource identity (private), URL only if authorized, timestamps, migration IDs, redacted failure logs, and rollback outcomes.

## Evidence template

Milestone / feature:
Backend SHA + image digest:
Frontend SHA + image digest:
Migrator SHA + digest:
Provider/version + schema version:
CI checks and result links:
Validation deployment status and revision:
HTTPS smoke / E2E results:
Security negative tests:
Migration/seed/rollback evidence:
Open issue / accepted non-blocking limitation:
Reviewer / approval:
Status: NOT RUN | FAILED | PASSED.

All deployments remain proposed until real credentials/resource access and owner-approved targets are available. This document does not create resources, publish images or connect an account.

Deployment checkpoints from [backend PR #95](https://github.com/sholehamed/eramesh-template-back/pull/95) (pending CI/merge; not authorization to promote):

### Schema-only Migrator checkpoint

The separate Migrator image now accepts `migrate` (e.g. `dotnet Migrator.dll migrate`); no command defaults to schema mutation. Set `Database__Provider=PostgreSql|SqlServer` and `ConnectionStrings__Application` using runtime-only migration privileges and a pre-created target database. On an initial or legacy installation that has not applied the reviewed normalized Permission.Code migration, explicitly approve `Identity__PlatformPermissions__AllowCodeUniquenessMigration=true` after reviewing the target. Without approval the job fails before schema writes. The job holds a database-local session lock, applies Identity then Media, verifies ledgers and exits nonzero on failure. A partial failure across module migrations is not a transactional rollback of the full deployment; inspect sanitized evidence and rerun the same approved version. Do not start the API after failure or assume a successful schema-only run has provisioned any login/seed data. See the session and background job schema preparation checkpoint below; the production runtime gate remains open.


### Core Seed and initial System administrator

Run the explicit `bootstrap` command with the schema-only job settings and installation metadata (`Product__Key`, `Product__DisplayName`, `Tenant__WorkspaceBaseDomain`). When there has never been a System identity, provide the following install-job-only runtime secrets/settings:

- `Identity__Bootstrap__InitialSystemAdmin__Enabled=true`
- `Identity__Bootstrap__InitialSystemAdmin__UserName`
- `Identity__Bootstrap__InitialSystemAdmin__Email`
- `Identity__Bootstrap__InitialSystemAdmin__Password` (15–128 characters, letters/digits/symbols, must not contain username; use an independently generated strong secret)

Use the existing BFF client settings when BFF is enabled (client ID, high-entropy secret, exact redirect URIs). Bootstrap seeds Master, reviewed permissions/menus and the one-time System administrator via the same trusted Identity scope; the command never runs Development user/sample seed, even if a development environment variable is present. Remove the initial admin password and disable its opt-in after success; do not pass it to the API runtime. Rerunning will not reset or reactivate existing users. A partial failure across seed contributors is not a guaranteed atomic full-install rollback; inspect evidence and use the reviewed reconciliation path if the first-install catalog is incomplete. The deployed Web readiness checkpoint below verifies the installed data without rerunning the seed; this is not a customer deployment authorization.

### Session and background job schema preparation

Both deployment modes now prepare Hangfire in the Application database and, only when `Identity__Bff__Enabled=true`, prepare the explicitly selected BFF session provider. Set exactly one of `Identity__Bff__PostgreSql__Enabled=true` or `Identity__Bff__SqlServer__Enabled=true` matching Database__Provider. Provide `ConnectionStrings__BffSessions` with migration privileges to a pre-provisioned database (may be the same as Application, or separate); runtime uses the named connection with restricted permissions. No implicit session database fallback. The BFF deployment lock is separate from the Application lock, and the reviewed DDL is verified in its transaction. The Hangfire provider installer runs without a worker; currently the default SQL Server heavy upgrade policy is preserved (known supported version 5/7/9; PostgreSQL 23), and the job verifies the ledger and monitoring read. Existing stores are not dropped. Back up, drain traffic and review upgrades before running the job; failure is not global rollback across schema stages. See the deployed Web readiness checkpoint below; do not promote until live acceptance passes.

Companion to [backend PR #96](https://github.com/sholehamed/eramesh-template-back/pull/96) (merged; see CI evidence below).

### Deployed Web readiness checkpoint

After the explicit Migrator `bootstrap` succeeds, start Web with matching provider and connection settings, BFF configuration (if enabled), product configuration, protected mounted PFX/keyring and runtime permissions. Remove initial admin secrets from the Web environment. Outside Development Web no longer runs Identity/Media migrations, Core/Sample Seed or Hangfire DDL. It validates both EF ledgers (no missing or future migrations), existing fixed active Master and System identity, the native client and configured confidential BFF client, the Hangfire version/monitoring read and BFF schema before starting traffic/workers. The existing granular cutover guard remains authoritative. Missing schema, missing seed or mismatched OAuth client stops startup: inspect sanitized evidence and run the reviewed deployment job, not an automatic repair. An existing disabled System account is not restored or re-granted by startup. Development retains local migration/seed behavior.

The previous blanket PostgreSQL host refusal is replaced by these provider-neutral readiness checks. TestServer smoke uses actual Production composition on disposable real databases with synthetic certificates; exact-head CI passed on both providers (see operational probes checkpoint below). This does not certify external HTTPS, reverse proxy, wildcard hosts, least-privilege database logins, browser auth or deployment recovery. Do not enable the Tenant workspace cookie bridge in Production: existing certification gate remains; no customer promotion until the outstanding acceptance is reviewed.

Companion to [backend PR #97](https://github.com/sholehamed/eramesh-template-back/pull/97) (pending CI/merge). No Angular runtime changes.


### Internal Web operational probes (F02/F08)

Backend [#96](https://github.com/sholehamed/eramesh-template-back/pull/96) merged at `fdab05ffa771362caf78859c21c9c845027f22af` with 8/8 exact-head CI (backend [52458910654](https://github.com/sholehamed/eramesh-template-back/actions/runs/52458910654), generation 52458910671, docs 52458910711). Front [#72](https://github.com/sholehamed/eramesh-template-front/pull/72) merged at `a045eae61ad2ca4d538a7b65bcc1de58335a93a7` with 6/6 exact-head CI (frontend 52456829218, generation 52456829194, docs 52456829208). Both provider Production TestServer checks passed; live deployment NOT RUN.

- `GET /health/live`: process HTTP liveness only; no dependency checks.
- `GET /health/ready`: read-only Identity and Media EF migration ledgers, Hangfire schema version and explicitly enabled BFF relational session schema. Five-second check timeout. No schema writes, seed, login or session creation.
- Anonymous, uncached text status only (200 Healthy or 503 Unhealthy); no per-check details or credentials. Neither route is part of the public API/Angular generated client. Both are excluded from OpenAPI. Use the backend container port directly (8080 in the standard deployment), not the Angular SPA; no extra public domain/path routing is required. At the approved deployment window configure the orchestrator readiness probe, then verify both endpoints from the internal network. Avoid restarting a healthy process merely because a database is temporarily unavailable.
- Scope: storage readiness is not proof of working TLS, browser auth, key persistence or full application data integrity. Startup retains existing bootstrap and cryptography validation. Proxy trust/HTTPS and live readiness remain separate acceptance tasks. Provider test exercises a healthy host and runtime loss of BFF schema (readiness fails, liveness stays healthy, no automatic repair). Exact-head CI passed on both providers (see reverse-proxy checkpoint below); local runtime and live Coolify changes NOT RUN.

Companion to [backend PR #98](https://github.com/sholehamed/eramesh-template-back/pull/98) (pending CI/merge). No Angular runtime changes.


### Explicit reverse-proxy trust (F08.02 / F04.06)

Backend [#97](https://github.com/sholehamed/eramesh-template-back/pull/97) merged at `ef4fc2f809719d5ce5c52bf5520bd55a63228889` after 8/8 exact-head CI (backend [52461340543](https://github.com/sholehamed/eramesh-template-back/actions/runs/52461340543), generation 52461340496, docs 52461340680). Front [#73](https://github.com/sholehamed/eramesh-template-front/pull/73) merged at `773dfa24fa0c9db3e0bbb33c86154e1850cdd3bd` after 6/6 green (frontend 52461371912, generation 52461371819, docs 52461371837). Both provider checks passed, including runtime BFF schema loss and independent liveness; live deployment NOT RUN.

The Web host accepts forwarded client IP and scheme only from the immediate trusted peer (one hop); it preserves the real Host and ignores X-Forwarded-Host/Prefix. Default framework loopback trust remains. For a container reverse proxy, set runtime-only `ReverseProxy__KnownProxies__0` to the verified **immediate proxy container IP**; subsequent exact peer addresses use indices 1, 2, etc. Do not use the public DNS/IP, client IP, or the database IP. No wildcard, CIDR or entire shared Docker network is trusted. If the proxy is recreated and its address changes, re-verify and update the allowlist before restarting Web; use a stable peer address where possible. Do not enable `ASPNETCORE_FORWARDEDHEADERS_ENABLED=true` (the automatic broad-trust middleware is rejected). Keep backend port private, configure the gateway to sanitize forwarding headers and preserve Host and path without stripping /api or /bff prefixes. For OIDC, route the actual configured callback, discovery and authentication endpoints to Web as required; verify external HTTPS redirects/callbacks rather than guessing routes. Angular continues to use same-origin /api and /bff; no browser URL or client change.

At approved deployment time inspect the proxy's actual immediate peer address on the backend network, set the exact allowlist, and validate HTTPS scheme, actual Host, authentication redirects, and a negative spoofed-header request. TestServer fixture covers trusted/untrusted peers, IPv4-mapped IPv6, one-hop processing, unchanged Host and invalid settings. Exact-head CI passed (see SPA routing checkpoint below); actual Traefik/DNS/TLS/browser certification and Coolify edits NOT RUN. The production Tenant workspace cookie pilot gate is unchanged. See [Microsoft proxy configuration](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/proxy-load-balancer) and [unknown proxy hardening](https://learn.microsoft.com/en-us/aspnet/core/breaking-changes/8/forwarded-headers-unknown-proxies).


### Fail-closed SPA routing and image smoke (F08.02 / F08.06)

Backend [#98](https://github.com/sholehamed/eramesh-template-back/pull/98) merged at `865309758cff201c7cde6d35561a4ad9c93040c7` with 8/8 exact-head CI (backend [52462842349](https://github.com/sholehamed/eramesh-template-back/actions/runs/52462842349), generation 52462842411, docs 52462842425). Front [#74](https://github.com/sholehamed/eramesh-template-front/pull/74) merged at `9a4887850a4b2cd8c079995a0374570c03091936` with 6/6 green (frontend 52462872288, generation 52462872183, docs 52462872161). TestServer trusted-proxy checks passed; no actual proxy configuration or live deployment.

The gateway must route `/api`, `/bff`, `/.well-known` (Identity publishes openid-configuration and jwks here) and the configured OIDC callback `/signin-oidc` to Web with paths and original Host preserved. Reserve the entire corresponding path segments, including case variants, on the SPA image; if a backend path accidentally reaches nginx, return 404 instead of index.html with 200. Likewise `/health` must not fall through to the SPA: probes are internal to Web, not publicly routed. Ordinary Angular deep links (/auth/login, /dashboard, /system) and names merely sharing a prefix continue to serve index.html. TLS/ACME challenge handling remains the gateway's responsibility; confirm configured callback and other auth routes as part of live acceptance. No Angular transport/route, backend endpoint, or permission changes.

The existing front-image-build job now starts the exact locally built image without publishing it, compares ordinary deep-link responses with index.html, and checks reserved routes return 404 and not the SPA shell. Container and probe files are cleaned up. Exact-head CI passed (see OIDC regression checkpoint below). This tests nginx inside the image, not the actual Coolify path priority, HTTPS or browser auth. Verify the gateway and internal probes at the approved deployment window; no live changes yet.


### Production OIDC discovery and gateway scheme regression (F04.06 / F08.06)

Front [#75](https://github.com/sholehamed/eramesh-template-front/pull/75) merged at `8e52bde5010a1118df7d68a0ec455ac49e806f73` with 6/6 checks after exact-head `c92baf318c32e8086cbc01361103fa3369885112` passed (frontend [52468064649](https://github.com/sholehamed/eramesh-template-front/actions/runs/52468064649), generation 52468064584, docs 52468064570). Initial image smoke run 52465227249 failed on connection reset at startup; bounded readiness retries and failure container logs fixed the probe without relaxing path assertions. Backend [#99](https://github.com/sholehamed/eramesh-template-back/pull/99) merged at `7ae7faf4dc016b1b00354d167d026eb4028a8c8b` with 8/8 green (backend 52465252463, generation 52465252442, docs 52465252473). Actual nginx image smoke passed. Live Coolify NOT RUN.

Extend the existing actual Production Web composition fixture on both disposable relational providers: use a synthetic immediate peer in TestServer before the real forwarding/authentication pipeline. With the verified trusted peer, an internal HTTP request carrying forwarded HTTPS must yield JSON discovery with the configured HTTPS issuer and canonical public endpoint URLs, and JWKS with public RSA key material only. Spoofed forwarded HTTPS from an unknown peer must be rejected even when the local-only insecure HTTP flag is present. Forged forwarded Host must not change metadata. No runtime policy, route, database schema, Angular contract, seed or permission change. Exact-head CI passed (see Migrator image checkpoint below). This is a TestServer simulation of the proxy hop; external TLS, actual gateway routing, full interactive BFF login/callback and tenant browser certification remain NOT RUN. Keep the existing Production tenant cookie-bridge gate unchanged.

Companion to [backend PR #100](https://github.com/sholehamed/eramesh-template-back/pull/100) (pending CI/merge).


### Executable Migrator image smoke (F02.03 / F08.05)

Backend [#100](https://github.com/sholehamed/eramesh-template-back/pull/100) merged at `914add25befe1cff6dcab4a49428d0917855e48d` with 8/8 exact-head CI (backend [52468476791](https://github.com/sholehamed/eramesh-template-back/actions/runs/52468476791), generation 52468476792, docs 52468476826). Front [#76](https://github.com/sholehamed/eramesh-template-front/pull/76) merged at `e8f5a1243a913fb9b2bd993abefa76b28a35c186` with 6/6 green (frontend 52468502364, generation 52468502409, docs 52468502528). Production OIDC discovery/JWKS regression passed on both providers; real TLS/browser deployment NOT RUN.

The existing backend image-build job now executes the exact built Migrator image (not just in-process methods). The CI-only script `scripts/ci/smoke-migrator-image.sh` verifies non-root identity, omitted/invalid commands exit 2, and missing configuration exits 1 on a network-disabled container. It then runs explicit migration, bootstrap and repeat bootstrap without install password/permission-cutover opt-in against sequential disposable PostgreSQL 18 and SQL Server 2022 containers on a private internal Docker network. Enables matching BFF session provider and uses the same Application database for session storage in the fixture. The script constructs its own synthetic settings, publishes no host DB ports, sends no production credentials, publishes no images, and removes fixture containers/network/temp files. Any failed command fails CI; existing provider tests separately inspect data and schema correctness. Exact-head CI passed (see Web image checkpoint below). This is a local container smoke, not a deployment job, least-privilege credential test or live recovery certification. No schema, runtime service, authorization, HTTP or Angular contract changes; actual deployment remains owner-approved only.

Companion to [backend PR #101](https://github.com/sholehamed/eramesh-template-back/pull/101) (pending CI/merge).


### Executable Production Web image after Migrator (F08.05 / F08.06)

Backend [#101](https://github.com/sholehamed/eramesh-template-back/pull/101) merged at `285eca744bd72f8f08b9d0b1493dfa8fa2476680` with 8/8 exact-head CI (backend [52470362804](https://github.com/sholehamed/eramesh-template-back/actions/runs/52470362804), generation 52470362805, docs 52470362745; actual Migrator image smoke job [162320301237](https://github.com/sholehamed/eramesh-template-back/actions/runs/52470362804/job/162320301237)). Front [#77](https://github.com/sholehamed/eramesh-template-front/pull/77) merged at `be9492aad265151b23733e0e0694ff9ce563a9da` with 6/6 green (frontend 52470389119, generation 52470389160, docs 52470389109). Actual Migrator image commands passed on both providers. Live deployment NOT RUN.

Extend the existing CI-only image smoke in the same disposable provider fixtures, after the actual Migrator bootstrap: generate three distinct fixture PFX credentials with required key usages, mount them read-only, initialize an isolated named keyring volume for the actual non-root Web UID, remove initial admin secret from Web settings, use Production and port 8080. An internal probe container's verified immediate IP is the only explicit trusted proxy. Check the real Web container liveness/readiness, product JSON and forwarded HTTPS OIDC discovery/JWKS with public keys only. Recreate Web using the same PFX/keyring volume and verify readiness and unchanged published keys. All fixture resources are cleaned up; no host ports, registry push or real deployment. No application code, schema, auth policy, public API or frontend changes. This proves container startup and stable configured signing certificates if CI passes, not end-to-end cookie/session continuity, real TLS, least-privilege DB credentials or actual Coolify mounted resources. New CI pending.

Companion to [backend PR #102](https://github.com/sholehamed/eramesh-template-back/pull/102) (pending CI/merge).
