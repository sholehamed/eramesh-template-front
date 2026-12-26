# F01.05 — same-origin transport, first increment

The shared API URL contract is `/api` and BFF URL is `/bff`. All browser environments use relative paths, including the legacy production import. Existing auth flow, cookie and CSRF policies are unchanged; BFF deployment/enablement remains gated by F04. No new UI or HTTP abstraction.

Backend uses Web.Shared.Util.ApiRoutePrefix for the default system, media, public, tenant and BFF bridge routes. Missing BackendPrefix resolves to api/. Existing spellings api, api/, /api and /api/ normalize to api/. Other values (including blank) fail before module/storage initialization: the OIDC endpoints already require /api; the template must not serve mismatched routes. Deployments with a custom prefix need an explicit migration to /api before using this template. No DB provider or schema changes.

## Local development

1. Configure the backend with the existing local disposable DB and dev settings. Start `dotnet run --project src/Web --launch-profile https` in the backend checkout (HTTPS port 7269 from launchSettings.json).
2. Trust the ASP.NET Core developer certificate locally. If Node does not use your OS trust store, export the **public** development certificate as PEM and point NODE_EXTRA_CA_CERTS to that trusted certificate before starting Angular. Do not copy the private key or disable TLS verification.
3. In the frontend checkout run `npm ci`, then `npm start -- --ssl` (use a locally trusted frontend certificate for browser HTTPS if needed). The Angular dev proxy routes /api and /bff to https://localhost:7269 and preserves the request Host. Restart ng serve after editing proxy settings. The local certificate and allowed-host settings for custom development tenant hosts must be configured deliberately; the default localhost proxy is not a certification of tenant host or BFF login.
4. Production static Nginx image deliberately does not pretend to be a backend: the deployment gateway must route /api and /bff to the matching API before SPA fallback, preserving trusted Host/proto and TLS. No localhost setting is compiled into the browser API URL. OIDC discovery/issuer, cookies, forwarded headers, host ownership, readiness and actual Coolify routes are F01/F04/F08 work.

## Acceptance and limits

- Backend prefix validation tests and frontend environment + existing RolesService/BaseService HTTP contract tests run in ordinary CI. Real local browser/proxy/DB acceptance is NOT RUN until integration/deployment.
- Existing legacy bearer, tenant resolve header, backend fallback mapping and Hangfire dashboard authorization need separate F04/F08 review before external exposure. No loosened security or production deployment in this slice.
- F01.01 product configuration, generic branding, runtime settings and template generation are still open. The initial HTML title is generic; existing tenant branding mechanism remains intact.
- AutoMapper 14 remains unchanged at the owner's instruction. Known advisory remains recorded and unresolved; no new suppression, upgrade or license purchase. Audit evidence is not permission to promote a vulnerable production release.
