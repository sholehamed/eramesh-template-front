# F00 frontend baseline

Use Node version in .node-version and npm 10.9.9 (package.json). Run from repository root:

```sh
npm ci
npm run build
npm run test -- --watch=false
docker build -t eramesh-template-front:local .
```

The test root now asserts the real router outlet, not the deleted CLI page. Component smoke fixtures provide required route, HttpClient testing and Material dialog dependencies; the permission-page test provides route input and checks service call. Application HttpClient is registered centrally. These are bootstrap checks, not certification of existing login, permission authorization, product features or BFF.

Frontend image is static SPA serving only; it deliberately does not act as a fake API or BFF endpoint. The actual Coolify gateway must route /api and /bff to the correct backend, including tenant host and TLS. Same-origin runtime environments, actual API configuration, session handling, production deployment and synthetic browser tests remain open F01/F03/F04/F08 work. Do not deploy the current image to real customers; no live deployment in F00 baseline. Production style budget defects are to be measured with the actual build; do not blanket-disable limits.

No Angular dependencies or shared component API were replaced. All later feature work follows AGENTS.md and FRONTEND-CONVENTIONS.md. Build/test/image CI exact-head evidence remains required.
