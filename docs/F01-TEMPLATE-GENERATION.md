# F01.04 — Generate a frontend project

From a clean committed checkout of this frontend template with the pinned Node/npm versions, Git and tar available (Git Bash on Windows is also suitable):

```bash
node scripts/create-product.mjs atlas-demo ../atlas-demo-front
cd ../atlas-demo-front
npm ci
npm run build
npm run test -- --watch=false
```

The destination must not exist, and its parent must exist. Use a lowercase product key of at most 40 characters. The generator exports only the listed tracked paths from the current Git commit; untracked files, local changes, node_modules, dist, Git history and the generator-only workflow are not exported. Review the committed template itself before generating — the generator is not a secret scanner. Never commit production credentials or personal data.

Only package.json name and the matching package-lock.json root names change; dependency versions and lock entries are preserved. The internal Angular workspace project ID, dist/eramesh-web/browser path, selectors, shared components and Docker/CI artifact contracts remain stable. This is an intentional internal compatibility contract, not the visible product name. Generated projects retain AGENTS.md, normal build CI and the documentation.

Configure product key/name, workspace domain and optional branding assets on the matching backend as described in F01-PRODUCT-CONFIGURATION.md. The frontend fetches existing same-origin /api/public/product; no per-product API hostname or hardcoded credentials are generated. Local development uses the existing proxy. Product-specific landing copy and assets are still pending removal/review; this is generation infrastructure, not a fully generic production UI.

## Verification

Template generation CI creates two independent projects (atlas-demo, northwind-demo), checks source identity, manifest/lock consistency and absence of an untracked marker, runs clean npm ci, production build and existing unit tests for each. Record actual exact-head check results when available. External database/runtime and cross-repo browser smoke tests remain separate gates.
