# F01.01/02 — public product configuration, initial increment

An installation configures product identity centrally in the backend. The browser reads the explicitly allowlisted public DTO from GET /api/public/product; the service supplies existing shared sign-in, sidebar and footer and the initial document title/favicon. The endpoint is anonymous read-only metadata, not a feature permission or privilege grant, and returns no configuration object, secrets, tenant membership or entitlements. API/BFF paths remain fixed from F01.05.

## Settings (configuration keys and environment variables)

| Configuration key | Environment variable | Semantics |
|---|---|---|
| Product:Key | Product__Key | lower-case slug, max 40 |
| Product:DisplayName | Product__DisplayName | human-visible name, max 100 |
| Tenant:WorkspaceBaseDomain | Tenant__WorkspaceBaseDomain | existing DNS-only workspace setting; no scheme/port/path, required outside Development |
| Product:LogoLight | Product__LogoLight | optional same-origin static image path |
| Product:LogoDark | Product__LogoDark | optional same-origin static image path |
| Product:Favicon | Product__Favicon | optional same-origin static image path |

No secret is a Product field. Development missing key/name/domain defaults to eramesh/EraMesh/localhost; any non-Development deployment requires explicit settings and invalid fields fail before module/storage initialization. Set the three required keys on existing deployments before changing image. Example isolated install: sample, Sample Product, example.test; actual production uses operator-approved values and DNS. Place optional assets in frontend public/ under the chosen paths, or omit them for text branding. Use existing assets only with appropriate permission. Frontend fetch has bounded timeout and generic presentation fallback on error (availability status unavailable); no fabricated session, host authority, permission or business data.

WorkspaceBaseDomain remains the same existing security configuration key; explicitly supplied values are normalized once at host startup for existing policy consumers. Missing Development values do not enable a host authorization policy. No trust in browser metadata or headers, no change to authorization rules. CORS development fallback now uses the validated product domain instead of a hardcoded product. Existing Master Tenant seed/UUID, roles, DB/provider, migrations and permissions remain unchanged; product-specific seed values need a separate backward-compatible F01/F02 change. Do not rename or rebind an existing Master Tenant automatically. Landing-page commercial copy, product-only images, locale/timezone/currency, branding overrides and template generation still require further work; not complete. Existing browser auth remains legacy; production certification NOT RUN.

Tests: product settings strict validation, public endpoint allowlist, frontend same-origin configuration parse/load and unsafe assets fallback. CI evidence pending. No new UI system or API client framework. Revert compatible PR pair if necessary; no schema/data change.

## Follow-up — public shell

The existing public navbar and footer read ProductConfigurationService, use configured light/dark logos (one supplied logo works for both themes), and fall back to the product display name without new UI controls or a second API client. Public shell labels no longer hardcode Shinera; the landing page and commercial content/links still belong to the existing sample and require a product-specific review before deployment. No change to navigation or authorization. Existing service validation remains the shared contract. Build evidence pending.
