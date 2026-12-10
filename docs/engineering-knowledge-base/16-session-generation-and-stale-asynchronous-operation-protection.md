# Session generation and stale asynchronous operation protection

**Status** · Generation checks implemented at facade, strategy, request and routing boundaries. Independent remote sessions and cross-tab invalidation remain pending. [Checkpoint verification](README.md#checkpoint-verification).

## Business and engineering requirements

A logout or replacement login must revoke prior browser operations immediately. Functional requirements include stale-result rejection across SDK initialization, token reads, renewal, retries and protected route loading. Reliability requires identity-safe cleanup and abort handling. Latency should remain near ordinary promise/signal operations on the successful path.

## Architecture

### HLD

```text
Login / logout / expiry changes ownership
  ├→ Facade generation → application state, HTTP and routing decisions
  └→ Strategy generation → SDK state, cancel streams and callback evidence
```

### LLD

```text
Facade: operationGeneration → isCurrentOperation / isTokenAccessAllowed
Strategy: sessionGeneration → tokenOperationCancel$ rollover + evidence removal
HTTP: AUTH_SESSION_GENERATION → validate before retry and dispatch
Navigation: currentNavigation id + generation → abort obsolete activation
```

Sequence · A starts SDK initialization → facade and strategy each capture local generation → user enters logout → current role state is cleared and generations advance → provider cancellation stream closes previous work where supported → completion of A arrives → ownership checks prevent state restoration. A current operation's pending slot survives cleanup from A.

## Implementation chronology and repository references

1. `6dc6ffd` introduced initialization and logout ownership in `shared/authentication/src/lib/facade/auth.facade.ts` and `strategies/oidc-auth.strategy.ts`.
2. Checkpoint adds generation-tagging in `tokens/auth-session-generation.token.ts`, and checks in the interceptor, coordinator, callback recovery and route loaders.
3. `commerceops-shell/src/app/app.routes.ts` validates ownership around lazy MFE loading. The route tests simulate logout and permission revocation while loading. [Auth foundation commit](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) · [CO-14](https://kritisuman.atlassian.net/browse/CO-14) · [CO-15](https://kritisuman.atlassian.net/browse/CO-15) · [CO-17](https://kritisuman.atlassian.net/browse/CO-17).

From `shared/authentication/src/lib/facade/auth.facade.ts`:

```typescript
get sessionGeneration(): number {
  return this.operationGeneration;
}
```

Facade and strategy counters operate in different scopes. They are checked within the owning layer. No numeric configuration, shared persistent counter or distributed clock is used for generation. The provider rotates a replaying cancellation subject for token operations when invalidating ownership.

## Errors, fixes and verification

Specs model stale initialization, token exposure after logout, expected cancellation, old promise slot cleanup and permission revocation with a remote load pending. The implemented fixes validate before and after awaits, cancel subscriptions when feasible and abort only the targeted navigation. Historical traces of occurrence and original command output are historical evidence unavailable. Verify using facade, strategy, renewal coordinator, auth guard, auth recovery and `commerceops-shell/src/app/app.routes.spec.ts` tests, with exact observed commands in the parent. [Checkpoint verification](README.md#checkpoint-verification).

## Alternatives and production trade-offs

Abort signals reduce obsolete work but cannot guarantee third-party promises or cached imports are cancelable. Generation checks protect application acceptance even when an operation completes. Monotonic ownership is simple within an instance. Distributed sessions need explicit session IDs, revocation and propagation strategy. Additional checks modestly increase maintenance and coordination, and they prevent cross-user authorization errors. Plan telemetry for safe stale-work counts, reason enums and latency. Backend permission remains an independent control.

## Interview preparation

### Foundational and advanced questions

1. **What does one generation represent?** An ownership interval in a specific state or provider layer. Work created under a previous interval cannot publish to the current one.
2. **Why is `isAuthenticated()` alone insufficient?** Customer B can sign in while A's task is unresolved. Both can yield authenticated status at different times, so unchanged generation is necessary.
3. **Why check before and after awaiting?** A check before start prevents unnecessary work. A check after await prevents applying results that became obsolete while the operation was pending.
4. **Why does the facade expose its generation to HTTP?** The interceptor needs to identify whether a failed original request still belongs to the currently active browser session before retrying.
5. **Do the facade and strategy counters have to be equal?** They govern separate ownership boundaries and should be compared within their own scopes only.
6. **Why have both generation and cancellation?** Observable cancellation releases abandoned work where supported. Ownership rejects completion even if cancellation was late or unavailable.
7. **What does replaying cancellation accomplish?** A late subscription tied to an invalidated operation can observe the cancellation instead of waiting for a notification that already happened.
8. **What prevents older cleanup from clearing newer work?** Pending operations compare promise identity in their finalizers. Only the owner holding the relevant slot clears it.
9. **What does the route loader capture?** It captures an Angular navigation plus facade generation and rechecks permissions before starting and after settling remote load.
10. **Does local generation revoke a server-side token?** It protects future client-side application decisions. Token revocation and authorization require provider and resource-server policies.

### Principal Engineer scenarios

1. **Test logout during refresh. What do you control?** Hold refresh resolution, initiate logout, then release the stale provider result. Verify no token return and no protected HTTP retry.
2. **Three overlapping login attempts interleave with logout. What invariants matter?** Login is single-flight in its ownership interval, logout invalidates earlier work and finish handlers release only their own slots.
3. **A user rapidly switches tenants. How would you model ownership?** Pair identity and tenant scope with a monotonically revised session owner. Ensure data cache, router and HTTP contexts use the same tenant boundary.
4. **A remote import finishes after the guard aborts. What is the expected effect?** Browser downloads or import cache may complete. Activation and backend operations must still be denied under stale authority.
5. **A facade refactor removes post-await checks. How do you catch it?** Make a deterministic test resolve external work after a newer generation starts, and assert the old result cannot update or return as current.
6. **An SDK promise cannot be canceled. What alternatives preserve correctness?** Ignore obsolete results using the generation. Limit parallel old work with a separate policy if resource pressure warrants it.
7. **A CSS animation schedules navigation after logout. What owner should it capture?** The navigation intent needs a generation and validity check when the action executes. UI state at registration alone cannot authorize a later side effect.
8. **An old HTTP failure updates new user-facing errors. How do you design attribution?** Associate requests with generation, classify obsolete results as internal stale-work telemetry and ensure the user notification policy suppresses them.
9. **An operator says role revocation should eject an open page immediately. How do you assess it?** Separate permission data propagation from active snapshot monitoring, verify each and enforce resource-server permissions throughout.
10. **Multi-zone BFF instances disagree about session validity. What changes?** Introduce server-side authoritative session version/revocation, measurable consistency bounds and distributed observability. Browser generation remains a local guard.

### Follow-up and cross-questions

1. **Why not rely on a timestamp?** Ordering within one instance needs no mutable wall clock. Generation avoids clock skew and time resolution collisions.
2. **Can an overflow realistically matter here?** Ordinary tab usage is far below safe integer bounds. If persistence or distributed versioning is added, define the numeric domain and reset semantics deliberately.
3. **Which boundaries still need backend checks?** Every API and side-effecting command. The browser cannot protect stored data from external callers.
4. **How do you explain obsolete results to users?** Prefer coherent current-state UI and concise error classes. Older-session cleanup usually requires safe diagnostics rather than an end-user toast.
5. **Can two different router navigations share a session generation?** Yes. A navigation ID separates individual router effects while generation distinguishes session ownership.
