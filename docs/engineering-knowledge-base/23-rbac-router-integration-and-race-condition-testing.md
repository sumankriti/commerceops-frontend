# 23. RBAC router integration and race-condition testing

**Status:** In-progress CO-17. Match/activation tests and remote-import race tests exist in the working tree. Step 10.2.24.8.2 permission-aware navigation monitoring is wired as draft code and remains pending verification. The user previously confirmed 68 RBAC cases across four suites. See the [verification ledger](README.md#checkpoint-verification) for fresh results.

## Business requirement

A user who loses authorization during a route transition should never enter a protected page authorized under a stale decision. A subsequent navigation to a previously cached page must apply the current policy. Membership changes after a page is already mounted require independent verification.

- Functional requirements include current-session checking through guard wait and load, route reevaluation across reused components, distinction between denial and remote failure, and bounded watcher lifetime.
- Non-functional requirements include deterministic race tests, cleanup on terminal events or destroyed context, serialization of redirect effects and no remote page load for an initially unauthorized user.

## Architecture

HLD. The Router integration tests exercise the production shell route table. Test-controlled auth state and an independently held remote promise let the tests put a permission change precisely between two events.

```mermaid
flowchart LR
  Tests --> RealRouter
  TestAuthSignals --> RealRouter
  RealRouter --> Guards
  Guards --> ProductsLoader --> DeferredRemote
  RealRouter --> ShellOutcome
```

LLD. In-flight guard and loader gates bind to navigation and generation. The draft active-route monitor reads completed navigation state and current permissions after the router is idle.

```mermaid
flowchart LR
  Params[Navigation ID and session generation] --> ActivationWatcher
  AuthStatus --> ActivationWatcher
  PermissionSet --> ActivationWatcher
  TerminalEvents --> WatcherCleanup
  TerminalEvents --> DraftMonitor
  RouteSnapshot --> DraftMonitor
  PermissionSet --> DraftMonitor
  DraftMonitor --> AccessDenied
```

```mermaid
sequenceDiagram
  participant T as Test
  participant R as Angular Router
  participant G as Guard
  participant F as Deferred federation loader
  T->>R: Navigate to Products with permission
  R->>G: Match and authorize
  R->>F: Start import
  T->>T: Revoke permission
  G->>R: Cancel only current navigation
  T->>F: Resolve held import promise
  F-->>R: Finished import cannot activate stale view
```

## Chronology and source

1. The [6dc6ffd](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) auth baseline preceded CO-15 guard integration and CO-17 permission-driven cases.
2. The CO-17 working tree tests unauthorized and allowed deep links, route reuse, loss between guard and load, revocation during import, and denial on subsequent access to a cached remote.
3. The working tree contains `PermissionNavigationMonitor` and instantiates it in `App`. It checks route snapshot metadata on terminal events and reactive permission changes, skips during active navigation, and rechecks before issuing a guarded redirect. This is the paused implementation. Historical evidence unavailable for original local implementation commands or exact event timings.

| File                                                                                                 | Responsibility                                                                        |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `commerceops-shell/src/app/app.routes.spec.ts`                                                       | Integration paths through the production route table with controlled remote timing.   |
| `shared/authentication/src/lib/guards/permission.guard.spec.ts`                                      | Guard contract, ordering and subscription-lifetime coverage.                          |
| `shared/authentication/src/lib/guards/permission.guard.ts`                                           | Revalidate in-flight activation using generation, permission and navigation identity. |
| `commerceops-shell/src/app/app.routes.ts`                                                            | Import gate around Native Federation and policy for cached/reused routes.             |
| `commerceops-shell/src/app/core/auth/permission-navigation-monitor/permission-navigation-monitor.ts` | Draft post-activation snapshot reevaluation and replacement redirect.                 |
| `commerceops-shell/src/app/app.ts`                                                                   | Instantiates the draft monitor through dependency injection.                          |

Repository excerpt from the guard's in-flight predicate.

```typescript
const authorized =
  authFacade.isAuthenticated() &&
  authFacade.sessionGeneration === generation &&
  authorizationService.hasPermission(permission);
```

Dashboard and Products stamp their required permission into route data and configure `runGuardsAndResolvers: 'always'`. The monitor treats unknown required permission values as denial, traverses child snapshots and checks `redirectInProgress`. There is no dedicated monitor spec in the checkpoint evidence.

## Failures, fixes and verification

The tests represent time-of-check/time-of-use faults by revoking permission before or during a deferred load. The current implementation narrows those gaps through checks at match, activation and import, plus a generation-bound effect for active navigation. Loading a component once can remove the need for later imports, making route authorization independent of cache state important. The 68-case historical user baseline corresponds to 27 authorization-service, 19 guard, 11 denied-page and 11 route-integration cases visible in source. Production incident evidence and exact original debugging commands are historical evidence unavailable. [CO-15](https://kritisuman.atlassian.net/browse/CO-15), [CO-17](https://kritisuman.atlassian.net/browse/CO-17).

See the [verification ledger](README.md#checkpoint-verification) for exact current commands. A whole-suite pass is insufficient to claim active-route monitoring verified. Evidence still needed includes mounted-route revocation, intact public routes, terminal event ordering, competing navigation, permission recovery before redirect and repeated-loss suppression.

## Alternatives, operational considerations and limits

A check only in CanMatch lowers coordination cost while missing changes during loading and after mounting. Reactive checks add lifecycle and ordering complexity and support better UX. A server-side denial capability is essential for API data and is effective even with an old client build. Browser cancellation cannot recall an import or response already in flight. A claim-convergence and data-eviction policy must be evaluated separately to avoid leaving previously visible data in remote state. Scaling this design to many remotes requires documented route metadata rules and performance tests for repeated navigation revision updates.

## Interview preparation

### Foundational and advanced questions

1. **What race is this step addressing?** Permission can change between eligibility, component import, activation and a later period while the page is visible. Each stage needs its own evidence.

2. **What is a navigation ID used for?** It scopes cancellation and cleanup to one Angular navigation. An old effect cannot abort a subsequent navigation just because state happens to change again.

3. **Why also capture generation?** The same route and apparent permission can exist under two different accounts. A generation mismatch invalidates work initiated under the older account.

4. **What are terminal router events used for?** End, cancel, error and skipped events end monitoring for a matching navigation. The draft monitor also converts terminal events into a reactive revision used for snapshot reevaluation.

5. **Why test through the real Router?** Recognition, layout redirects, guard sequencing and component caching have framework behavior a direct guard invocation cannot cover.

6. **How do controlled promises improve race tests?** A test can hold the network-like import until a known point, trigger revocation and then release it. This avoids coupling assertions to arbitrary sleeps.

7. **What should a test assert beyond the final URL?** Check the remote-loader call count, whether the protected component appeared, final active layout, and that cancellation did not interrupt a separate navigation.

8. **What's the role of runGuardsAndResolvers always?** It reevaluates existing route configuration on subsequent navigations. It does not by itself react while no navigation is running.

9. **What should happen to an import that resolves after cancellation?** Its module may remain cached, but a canceled navigation must not activate its protected component. Side effects require separate consideration because processing cannot be rolled back universally.

10. **What does the draft monitor observe?** It reads auth status, current navigation, requiredPermission on the active snapshot tree and route terminal events. Its behavioral acceptance remains pending.

### Principal Engineer scenarios

1. **Revocation occurs after Products is visible. What verification blocks completion?** Mount Products first, revoke permission, advance Angular signal processing and assert a single replacement redirect to Access Denied. Also verify that visible protected content leaves the DOM.

2. **A new navigation begins while the monitor redirects. What do you require?** Specify ownership of competing intents. Test transitions with controllable promises and terminal events, and scope interventions to the route state that warranted them.

3. **Grants rapidly toggle under renewal. How do you avoid redirects thrashing?** Model convergence explicitly, revalidate immediately before effects and make duplicate transitions observable. Never debounce authoritative API denial just to improve visual stability.

4. **A reviewer proposes waiting 500 ms in tests. How do you respond?** Replace sleeps with test-controlled auth updates, deferred promises and explicit Router events. This provides stronger coverage and reliable CI.

5. **A cancelled navigation flips status to unauthenticated and back. Which session wins?** Neither lifecycle snapshot alone is sufficient. Apply generation and navigation-ID checks so the superseded attempt cannot enter with newer credentials.

6. **Products has a nested auxiliary route. What breaks first?** Check that route snapshot traversal evaluates applicable children and that loader decisions guard the correct boundary. Add an integration test for child permission precedence.

7. **When should a genuine remote outage surface?** Display fallback only while auth and the final permission policy hold. Record a revoked grant as an authorization cancellation.

8. **CI reveals an intermittent unexpected fallback. How do you diagnose it?** Record a redacted timeline of route ID, remote start and completion, guard verdict, route terminal event and generation changes. Compare the ordering against deterministic local tests.

9. **What happens when route metadata and guard policy drift?** The active monitor may make a different decision from initial activation. Use a regression that asserts route policy consistency before adding more protected routes.

10. **How would you handle more remotes than your team can test manually?** Define a small shared policy contract and add route conformance tests per remote. Keep selected full-stack browser flows for high-risk boundaries and varied deployment versions.

### Follow-up and cross-questions

1. **Why does one passing smoke test fail to prove the monitor?** The current smoke covers successful browser navigation through a test provider. Mounted permission revocation, concurrent redirects and metadata handling require different scenarios.

2. **Can a protected route briefly display data after server revocation?** A client learns of changes on its synchronization boundary. The API must reject unauthorized requests immediately under its own policy, and the UI needs a verified convergence and cache-eviction strategy.

3. **What coverage would catch watcher leaks?** Navigate repeatedly through success, cancellation and error, destroy the injector and verify a later permission change triggers no obsolete side effects.

4. **Does redirect replaceUrl guarantee the user cannot reenter with back?** It replaces the current history entry. Other history entries can still request a protected route and must go through current guard policy.

5. **Would a post-activation watcher supersede CanMatch?** They address different phases. CanMatch prevents an unauthorized load from starting, while post-activation monitoring handles changes to an already active route.
