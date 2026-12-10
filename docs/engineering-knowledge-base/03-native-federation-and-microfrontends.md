# Native Federation and microfrontend architecture

**Status — implemented for Shell and Products.** Local and production manifest configurations exist. Independently authenticated microfrontends, production delivery and runtime release compatibility need further evidence.

## Requirements and design

The operator should open Products inside the shell with a consistent navigation and failure-recovery experience. The Products team needs standalone development and the shell needs a stable feature exposure. Browser asset loading must tolerate missing entries, wrong exports or interrupted auth, while keeping protected data behind API controls.

**High-level design**

```text
Shell deployment → Shell manifest → Products deployment → Products feature module
Each deployment publishes its own bootstrap assets and remoteEntry.json
```

**Low-level design**

```text
Shell main.ts or main.prod.ts → initFederation → import('./bootstrap')
Router → loadProductsPage → loadRemoteModule('commerceops-products', './ProductsPage')
Authenticated load failure → RemoteUnavailable → browser reload on retry
```

**Load sequence**

```text
Browser → Shell: fetch bootstrap and selected manifest
Shell → Products host: resolve remote metadata
Operator → Shell route: navigate to Products
Route → Auth and policy: validate current session and required permission
Route → Remote: import feature module
Route → Navigation: revalidate session ownership after async work
```

## Chronology and responsibilities

1. `2ca83e4` introduced the Shell host and Products remote. Products exposes a feature component and retains a separate application bootstrap.
2. `ab4387d` aligned Products local, static and E2E ports to 4201, separating it from Shell 4200.
3. `d238287` added `commerceops-shell/src/main.prod.ts`, the production manifest and a build configuration that selects that production source.
4. `0b4469a` refined the remote-unavailable component and introduced shared logging primitives. The current loader logs its failure through the browser console.
5. The checkpoint wraps feature loading with authentication generation and permission checks. Session and route revalidation after late permission changes remains the paused monitoring milestone.

| Path                                                                                       | Responsibilities                                 |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `commerceops-shell/federation.config.mjs` and `commerceops-products/federation.config.mjs` | Host/remote names and shared dependency policy   |
| `commerceops-shell/public/federation.manifest{,.prod}.json`                                | Remote name and local or configured Vercel entry |
| `commerceops-shell/src/main.ts`, `commerceops-shell/src/main.prod.ts`                      | Bootstrap federation before Angular              |
| `commerceops-shell/src/app/app.routes.ts`                                                  | Auth-aware feature import and fallback           |
| `commerceops-products/src/app/pages/products-page.ts`                                      | Exposed component                                |

Exact loader excerpt from `app.routes.ts`:

```ts
const { ProductsPage } = await loadRemoteModule<{
  ProductsPage?: Type<unknown>;
}>('commerceops-products', './ProductsPage');
```

Both federation configurations derive shared packages from `package.json` with singleton and strict version settings, skip unused RxJS secondary entry points, and enable dense chunking and externals. Workspace mapping examples are commented, so they are not evidence of cross-remote shared auth DI. Shell development resolves Products at `http://localhost:4201/remoteEntry.json`. The production manifest contains a Vercel URL. A manifest value establishes configuration, not deployment health.

## Verification and failures

`npx nx run commerceops-products:serve` is the exact Products server command configured in shell Playwright. `npx nx run commerceops-shell:serve-static` is the configured shell CI server command for that Playwright project. The CI workflow currently comments out the E2E steps. Local task commands and results are in the [checkpoint verification](README.md#checkpoint-verification). Historical evidence unavailable for live deployment commands, remote response timings and browser traces.

Commit `ab4387d` corrects the Products static and E2E port mismatch. The original site error message is historical evidence unavailable. Missing `ProductsPage` exports and remote loading errors are explicitly handled in source and tests as modeled failure paths.

## Alternatives and trade-offs

Native Federation allows ESM-based runtime composition, shared dependency constraints and independent artifacts. A static Angular library reduces startup fetches and the number of failure domains at the cost of requiring a host rebuild to ship Products. An iframe isolates globals and dependency versions while adding communication, sizing, accessibility and identity complications. Strict singletons reduce duplicate bundle cost and injector inconsistencies, but major library upgrades can require coordinated rollout. Remote code with host privileges must be trusted and deployed with provenance. Keep zone/runtime compatibility, manifest caching and operational rollback explicit.

[CO-3](https://kritisuman.atlassian.net/browse/CO-3) · [CO-15](https://kritisuman.atlassian.net/browse/CO-15) · [CO-18](https://kritisuman.atlassian.net/browse/CO-18) · [CO-19](https://kritisuman.atlassian.net/browse/CO-19) · [Initial federation](https://github.com/sumankriti/commerceops-frontend/commit/2ca83e4) · [Production entry](https://github.com/sumankriti/commerceops-frontend/commit/d238287) · [Correct Products port](https://github.com/sumankriti/commerceops-frontend/commit/ab4387d)

## Foundational and advanced interview questions

1. **What is the host–remote contract?** Shell names the Products remote and exposure. Products publishes matching remote metadata and an Angular component export compatible with the shell runtime.
2. **What does a manifest provide?** It maps remote names to metadata URLs. Environment-specific manifests permit different deployment endpoints without changing logical feature names.
3. **Why initialize before Angular bootstrap?** Browser module resolution must know federation mappings before resolving components and shared packages. The two-stage bootstrap makes initialization ordering explicit.
4. **What does a singleton constrain?** The composed runtime should use one compatible shared package instance. This matters for Angular identity and dependency injection across host and feature.
5. **What does strict versioning trade away?** It makes incompatible combinations fail explicitly, protecting runtime consistency at the cost of requiring coordinated or compatible rollouts.
6. **Why expose a component instead of the remote App?** The component integrates beneath shell layout and route ownership without starting the remote's separate root bootstrap.
7. **Do route guards prevent all remote fetches?** The bootstrap can read metadata ahead of guarded feature navigation. The route protects activation and prevents unauthorized feature loading at the point the loader is invoked.
8. **What does the fallback guarantee?** A compatible authenticated route can show recoverable UI when the remote fails. A session or permission change causes navigation abort instead of an infrastructure fallback.
9. **Which dependency should stay private?** Feature-specific dependencies without cross-runtime identity requirements can remain remote-owned to reduce host–remote version coupling.
10. **How do import maps affect caching?** Entries point to artifact versions. A stale map can reference removed chunks, so deployment should retain old immutable assets during rollout.

## Principal Engineer scenarios

1. **How do you triage a blank Products route after deployment?** Check manifest resolution, metadata status, shared version diagnostics and export shape separately, restore the previous mapping and verify the fallback works.
2. **How do you publish a Products upgrade ahead of the Shell Angular upgrade?** Publish to a versioned address, run the candidate remote against the deployed shell, promote only when compatibility holds and keep rollback artifacts.
3. **How do you prevent stale metadata from pointing to removed CDN chunks?** Retain previous immutable chunks, give manifest/metadata suitable revalidation, and monitor missing chunk errors by release ID.
4. **How do you respond when a trusted remote host is compromised?** Remove that origin from the manifest and restrict trusted sources, inspect affected sessions and credentials, and rebuild provenance controls for deployable artifacts.
5. **What should happen when logout occurs during a remote import?** Allow the browser import to settle but abort the route when ownership changes, prevent stale UI activation and verify denied network actions at the API boundary.
6. **What do you compare when a remote fails only inside the shell?** Compare standalone and composed version resolution, route-only providers, stylesheet scope and exposed module. Keep a contract test that creates the component in the host runtime.
7. **How do you reduce a Products cold load that dominates the mobile performance budget?** Separate manifest resolution, network transfer and Angular render with timings, then reduce critical bundle dependencies or change when public metadata is fetched.
8. **How do you keep the shell usable while the remote host is failing?** Ensure metadata and feature loading have bounded behavior, preserve shell fallback from bootstrap errors, and use per-feature availability telemetry.
9. **How do you evaluate a request to iframe a partner feature?** Evaluate origin trust and privilege boundary first. Use a constrained message contract and sandboxed permissions if independent code trust is necessary.
10. **How do you reduce correlated failures across dozens of remotes?** Measure shared library and manifest coupling. Reduce exposed dependencies, create compatibility SLOs, and consolidate features lacking organizational release separation.

## Challenging follow-ups

1. **Does a singleton imply a single AuthFacade across independently bootstrapped apps?** Shared JavaScript identity and a shared Angular root injector are separate properties. Each bootstrap needs an explicit auth ownership decision.
2. **Why keep both 4200 and 4201?** Standalone host and remote processes must be distinguishable for readiness probes and manifest resolution. Port collisions can false-positive a browser test.
3. **Can the shell expose Products APIs safely just because the route is protected?** Data authorization belongs to the API. A user or script can bypass browser routing entirely.
4. **How do you keep mutable manifests from obscuring audit history?** Publish a versioned mapping and immutable artifact identifiers, record promotion and rollback, and correlate browser events to a safe release ID.
5. **When does an import fail after a 200 response?** Causes include an incorrect MIME type, missing transitive chunks, incompatible share configuration or missing exports. Transport success alone cannot verify feature activation.
