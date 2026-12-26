# F00 dependency and merge review

## Baseline evidence

| Repository | Verified PR head | CI run | Result |
|---|---|---|---|
| Backend | f2f06be8a0cd621a0f399e62b2002dbd2bcbcb9a | [51995061449](https://github.com/sholehamed/eramesh-template-back/actions/runs/51995061449) | 102 BFF + 193 Identity unit/HTTP + 17 BFF + 134 Identity SQL Server = 446 passed, no skips; API and Migrator images built |
| Frontend | 04ff7d6e99bcd166a95820e5f443b97c8ca12aab | [51993886879](https://github.com/sholehamed/eramesh-template-front/actions/runs/51993886879) | 12 tests passed; production and image build passed |

Both PR #2 branches were squash merged: backend 9379ed5aa579f4bdcf8f1e77e9a70d1acc15b11f; frontend baeb432131edb453e4b593e15a125ed4bf97589c. These are PR-head test results, not a claim about a new merged revision or deployment. PostgreSQL, actual Migrator execution, browser end-to-end flows and production validation remain NOT RUN.

## F00.03/F00.07: dependencies

- NuGet uses central versions and transitive pinning. This change removes the inherited advisory suppression and explicitly enables direct/transitive restore audit; normal compiler warnings remain visible. A JSON report from the restored full solution includes direct/transitive vulnerabilities.
- npm uses the committed package-lock with pinned npm and Node, and audits the lockfile (including dev dependencies). No automatic upgrade or forced lockfile rewrite.
- Dependency-report jobs are **evidence collection**, not proof of vulnerability-free code. A malformed report, command failure or audit service error fails the job; genuine vulnerability findings must be reviewed separately rather than pretending they are a clean bill of health. The release gate is still open; do not promote if a high/critical issue is unresolved or the audit is unavailable. Establish an enforced release policy during F08/F09; do not add blanket exclusions.
- AutoMapper remains 14.0.0 until the owner selects a lawful, patched license path. [GHSA-6vhm-j9h7-f9gh](https://github.com/advisories/GHSA-6vhm-j9h7-f9gh) and [GHSA-gpwp-5797-mjff](https://github.com/advisories/GHSA-gpwp-5797-mjff) identify recursive mapping denial of service; the advisory lists versions 15.1.4 and 16.3.0 as fixed. Minimal patch candidate is 15.1.4, but [15.x requires a license and changed DI/configuration signatures](https://docs.automapper.io/en/latest/15.0-Upgrade-Guide.html). Owner must confirm applicable license/eligibility; then validate registration, all maps, projections and provider tests. Do not copy secrets into source or suppress license messages. This is a release blocker, not an accepted risk.
- PostgreSQL provider version alignment, storage adapters and migration compatibility are open F02. Existing 355 backend compiler/analyzer warnings and frontend style budget debt require review; do not silence them. Third-party theme/asset license and secret history audit remain open F00.08.

## Maintainer action

At the baseline inspection both main branches reported unprotected. Repository owner must configure branch rules/rulesets requiring PRs and exact-head checks (GitHub administration permissions are not assumed). Required names: backend docs-check, back-build-test, back-db-sqlserver, back-image-build, back-dependency-report; frontend docs-check, front-build-test, front-image-build, front-dependency-report. Add PostgreSQL and cross-repo E2E checks when implemented; require review of advisory evidence and release blockers. Avoid bypass and direct pushes. This document and PR template do not activate branch protection.

No API, UI, DB schema or deployment changes in this slice. Rollback: revert these CI/docs changes if tooling is incompatible, but do not reinstate hidden advisories as an approved fix.
