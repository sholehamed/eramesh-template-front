# F00 frontend baseline

Use Node version in .node-version and npm 10.9.9 (package.json). Run from repository root:

```sh
npm ci
npm run build
npm run test -- --watch=false
docker build -t eramesh-template-front:local .
```

The test root now asserts the real router outlet, not the deleted CLI page. Component smoke fixtures provide required route, HttpClient testing and Material dialog dependencies; the permission-page test provides route input and checks service call. Application HttpClient is registered centrally. These are bootstrap checks, not certification of existing login, permission authorization, product features or BFF.

Frontend image is static SPA serving only; it deliberately does not act as a fake API or BFF endpoint. The actual Coolify gateway must route /api and /bff to the correct backend, including tenant host and TLS. Same-origin runtime environments, actual API configuration, session handling, production deployment and synthetic browser tests remain open F01/F03/F04/F08 work. Do not deploy the current image to real customers; no live deployment in F00 baseline. Production budget baseline (first CI build 51993447350): initial 1.08 MB and largest component style 51.94 kB (sidebar); the old 1 MB / 8 kB error ceilings blocked both native and Docker builds. Keep the existing warning thresholds (500 kB / 4 kB) and temporarily bound the component style error ceiling at 54 kB, not disabled. Tenant sign-in is lazy-loaded; second CI build 51993709275 measured 854.01 kB initial (163.29 kB estimated transfer), so the original 1 MB initial error ceiling is restored. F05 must reduce duplicated theme/layout styles, measure and ratchet ceilings down; this is temporary baseline debt, not approval of further bundle growth.

No Angular dependencies or shared component API were replaced. All later feature work follows AGENTS.md and FRONTEND-CONVENTIONS.md. Build/test/image CI exact-head evidence remains required.

Verified exact-head evidence and outstanding release gates: [F00 dependency and merge review](F00-DEPENDENCY-REVIEW.md).
