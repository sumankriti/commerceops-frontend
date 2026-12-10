# 20. Angular route guards and protected microfrontend loading

**Status:** Implemented for shell and Products navigation. Jira records CO-15 Done with automated and test-provider browser evidence. CO-17 permission-aware monitoring of already-active routes is pending verification. The [verification ledger](README.md#checkpoint-verification) records the current run.

## Business requirement

Only authenticated operators with Products access should enter its shell route, with a safe login or denial path for others. A Products remote failure must let the authenticated shell remain usable. Browser routes guide access while the business API independently authorizes operations.

- Functional requirements include public login and auth error routes, protected shell children, initialization wait, pre-load authentication and authorization, post-load revalidation, and a remote unavailable page for infrastructure failures.
- Non-functional requirements include fail-closed cancellation, a bounded 15-second guard wait, cleanup of watchers, lazy loading, and tenant- and operation-aware API decisions outside the browser.

## Architecture

HLD. The shell coordinates routing and decides when to load the remote. Import-map metadata may be initialized during startup even when a protected page never loads.

```mermaid
flowchart LR
  Operator --> ShellRouter --> GuardPolicy
  GuardPolicy --> Dashboard
  GuardPolicy -->|allowed| ProductsLoader --> ProductsRemote
  ProductsLoader -->|dependency failure while allowed| RemoteUnavailable
  ProductsRemote --> BusinessAPI
```

LLD. The Products permission guard composes auth match and activation checks. The loader captures session generation and uses the current permission before starting and around async completion.

```mermaid
flowchart LR
  CanMatch --> AuthFacade
  CanMatch --> AuthorizationService
  CanActivate --> AuthFacade
  CanActivate --> AuthorizationService
  Loader[loadProductsPage] --> AuthFacade
  Loader --> AuthorizationService
  Loader --> NativeFederation[loadRemoteModule]
```

```mermaid
sequenceDiagram
  participant R as Angular Router
  participant M as Match and activation guards
  participant L as Shell Products loader
  participant F as Federation remote
  R->>M: Match and activate eligible route
  alt Allowed for the current session
    M-->>R: Allow
    R->>L: Load component
    L->>F: Import exposed ProductsPage
    F-->>L: Value or dependency error
    L->>L: Recheck session and permission
  else Auth or permission decision
    M-->>R: Redirect or cancel
  end
```

## Chronology and source

1. [2ca83e4](https://github.com/sumankriti/commerceops-frontend/commit/2ca83e4) initialized the shell and Products federation workspace. [d238287](https://github.com/sumankriti/commerceops-frontend/commit/d238287) added the production federation entry point and manifest.
2. [6dc6ffd](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) provided the auth state model consumed by the later shell guard implementation. CO-15 records protected routing verification and CO-16 records live Products rendering in a user-reported checklist.
3. The working tree layers CO-17 permission guards over the auth boundary and rechecks permission during remote import. Historical evidence unavailable for original implementation commands or intermediate local revisions.

| File                                                       | Responsibility                                                                            |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `commerceops-shell/src/app/app.routes.ts`                  | Public routes, protected child routes, Products lazy loader and remote fallback.          |
| `shared/authentication/src/lib/guards/auth.guard.ts`       | Auth state, initialization wait, safe redirects and generation-bound activation watching. |
| `shared/authentication/src/lib/guards/permission.guard.ts` | Preserve auth outcomes and apply permission at match and activation.                      |
| `commerceops-products/federation.config.mjs`               | Expose the Products component to the shell through the federation contract.               |
| `commerceops-shell/src/app/app.routes.spec.ts`             | Drive real Angular Router with controlled auth state and remote-loader outcomes.          |
| `commerceops-shell-e2e/src/example.spec.ts`                | Run the browser shell-to-Products smoke using a test provider.                            |

Repository excerpt from the protected route loader.

```typescript
const { ProductsPage } = await loadRemoteModule<{
  ProductsPage?: Type<unknown>;
}>('commerceops-products', './ProductsPage');
```

The shell adds `runGuardsAndResolvers: 'always'` to protected child routes to recheck navigations that reuse a component. Guard return values distinguish redirects from in-progress cancellation. A false `CanMatch` can permit route matching to fall through, so the auth guard explicitly aborts its own canceled navigation when its ID remains current.

## Failures, fixes and verification

The CO-15 Jira comment records 890 passing automated tests, including 26 new cases and 21 Angular Router integration cases, one successful test-provider Chromium smoke, and passing production build and diff checks with warnings. CO-16 captures user-reported live provider evidence. Current tests exercise missing remote exports, initialization deadlines, wildcard handling, and logout before or during lazy loading. Original failure logs and full historical commands are historical evidence unavailable. The [verification ledger](README.md#checkpoint-verification) lists exact fresh commands and outcomes. [CO-15](https://kritisuman.atlassian.net/browse/CO-15?focusedCommentId=10001), [CO-16](https://kritisuman.atlassian.net/browse/CO-16?focusedCommentId=10002), [CO-17](https://kritisuman.atlassian.net/browse/CO-17).

The remote loader distinguishes loss of authorization from genuine dependency failure so losing access cannot display an infrastructure fallback as if authorization still held. A dynamic import already started may finish or enter a module cache. The router can still prevent activation.

## Alternatives, operational considerations and limits

Eager loading simplifies startup topology but incurs cost for users without eligible work and widens the failure boundary. A router availability guard alone has a race before lazy import. A remote-side guard works for standalone views but adds duplicated policy and a separate session risk. The shell match, activation and load checks improve security and reduce avoidable downloads while increasing coordination tests and local policy wiring. API authorization covers requests independently, including those made outside the shell. Standalone remote auth orchestration remains CO-18. Removing the temporary authenticated test route is part of CO-19.

## Interview preparation

### Foundational and advanced questions

1. **What does CanMatch guard?** It controls whether a route configuration is selected during matching. For Products it can redirect or cancel before the lazy page import is invoked.

2. **What does CanActivate add?** It checks eligibility for entering a selected route. This gives a later decision if a permission or session changed after route matching.

3. **Why is a guard not a business API control?** A router only controls the Angular client's normal workflow. A caller may use the API independently, so each resource operation needs API-side identity and policy enforcement.

4. **Why does Angular return a UrlTree from a guard?** It lets the router manage a deliberate redirect within the current navigation flow. This reduces the contention introduced by imperatively trying to start another navigation from a guard.

5. **Why does false from CanMatch need care?** Angular can try other route matches after false. The shell aborts matching for a canceled current auth navigation so a wildcard cannot silently redirect it.

6. **What does session generation represent here?** It identifies the session epoch under which the navigation was authorized. A newly signed-in account should never complete another account's pending navigation.

7. **How does lazy remote loading differ from metadata loading?** Federation can fetch manifest and remote entry metadata at startup for its module map. The permission gate applies to starting the exposed Products page import.

8. **What happens at an initialization timeout?** The authentication guard returns the public auth error route after its bounded wait. The app avoids silently rendering a protected page or waiting forever.

9. **Why keep a shell-local fallback?** A failed remote entry or missing export should leave navigation and shell recovery open. The fallback reduces the blast radius of independent remote deployment errors.

10. **What do runGuardsAndResolvers settings buy?** They trigger guard rechecks for a new navigation even when Angular reuses a route, such as a query change. They do not generate a navigation when current access changes on its own.

### Principal Engineer scenarios

1. **A metadata call still occurs for a denied user. How do you investigate?** Observe bootstrap and page import separately. Verify the exposed page loader was not called, then evaluate if metadata confidentiality or startup performance justifies a different federation initialization design.

2. **The remote chunk fails intermittently after deployment. How do you reduce incidents?** Check manifest-to-artifact consistency, CDN cache and exposed module names. Keep immutable versioned chunks available across rollouts and correlate fallback rates with remote deployment IDs.

3. **An operator logs out while Products is loading. What must hold?** Bind the operation to its original generation and cancel only that navigation when it changes. Do not assume the import itself can be interrupted, and verify no stale component activates.

4. **Products was previously loaded and remains cached. How do you test denial?** Complete a valid navigation once, revoke permission, then attempt Products again with the cached module available. Assert the denial route and that the cached component does not render.

5. **You discover a permission grant after a guard snapshot. Should it change the current navigation?** Keep a deterministic decision for that attempt and let the operator retry if necessary. Improving instant grant UX must not relax handling of losses or stale sessions.

6. **A shell refactor merges the public and guarded route trees. What acceptance cases matter?** Exercise direct login and auth error during initialization, unknown URL redirects, denied and expired deep links, and authenticated lazy activation. Detect loops by recording navigation outcomes.

7. **Two independent teams want separate auth providers. How do you respond?** Define the host-to-remote identity contract first and separate standalone deployment flows from hosted composition. Independent providers increase token audience, logout and privilege drift risks.

8. **A new Products alias should work for a tenant with access. What do you require?** Reuse the same permission policy at match and activation and include the alias in return URL policy only if needed. Test tenant-specific API denial even when the route permits viewing the UI.

9. **Guard delay adds perceptible latency. What measurements matter?** Separate bootstrap-to-auth-ready time, guard wait and remote import/FCP. Set budgets per stage before adjusting timeouts or preloading.

10. **A remote wants background prefetch. What rule would you set?** Allow it only under explicit trust and permission decisions, with revocation and cost behavior documented. Measure whether speculative loading helps enough to justify startup contention.

### Follow-up and cross-questions

1. **Can a router cancel an import already queued?** Router cancellation prevents activation but JavaScript dynamic import has no general abort control. Network, module cache and evaluation side effects need separate threat and failure analysis.

2. **Why repeat the permission check in the loader if activation already watched it?** The asynchronous network boundary can straddle changes after the guard decision. Capturing and checking session ownership at the loader covers its stage and distinguishes authorization cancellation from dependency failure.

3. **Why preserve auth cancellation rather than treating it as denial?** A transitional or superseded navigation may be superseded by a newer intent. Sending it to Access Denied would convert lifecycle contention into an incorrect policy outcome.

4. **Should route eligibility be built into the remote manifest?** A manifest describes module discovery. Authorization depends on the current session and entitlement, so putting secrets or authoritative permissions there makes distribution harder and still requires an independent policy check.

5. **Which test catches a wildcard redirect race?** Use the real route configuration and drive an overlapping logout and Products match, then assert the original navigation does not become an unintended dashboard route. A mocked guard verdict alone misses router fallthrough.
