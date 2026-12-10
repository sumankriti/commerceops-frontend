# Concurrent token renewal and single-flight request handling

**Status** · Same-generation application-triggered renewal and one-shot safe-method retry implemented. SDK timer concurrency and multi-tab coordination remain separate verification scope. [Checkpoint verification](README.md#checkpoint-verification).

## Business and engineering requirements

Concurrent dashboard calls should recover from an expired token without flooding the identity provider or duplicating mutations. Functional requirements include trusted-API gating, renewed token reuse, current-generation single-flight and one retry for eligible GET or HEAD requests. Non-functional requirements include bounded work, predictable ownership, consistent failure propagation and independent session isolation.

## Architecture

### HLD

```text
Many API calls → 401 recovery → one TokenRenewalCoordinator → facade → SDK
                         └→ each current request replays once with renewed token
```

### LLD

```text
request context → generation + rejected Authorization value
  getAccessToken → different current token? → reuse
                 → else pending renewal(generation, promise)
  renewed value + generation checks → cloned downstream retry
  promise.finally → clear only when same promise still owns slot
```

Sequence · A and B receive 401 for the same current credential → each checks current SDK token → A registers generation-scoped renewal → B joins it → SDK returns one newer token → each outer request can retry once. If C reaches recovery later and sees the already-renewed token, it skips another refresh.

## Implementation chronology and repository references

1. `6dc6ffd` added the authentication strategy and facade.
2. Checkpoint adds `shared/authentication/src/lib/services/token-renewal-coordinator.ts`, `interceptors/auth-recovery.interceptor.ts` and `policies/auth-retry.policy.ts` alongside strategy forced refresh.
3. Ownership tests cover overlapping generations and obsolete cleanup. Recovery tests exercise status, safe methods, dropped ownership and unchanged credentials. Precise local edit chronology is historical evidence unavailable. [Auth foundation commit](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) · [CO-16](https://kritisuman.atlassian.net/browse/CO-16) · [CO-18](https://kritisuman.atlassian.net/browse/CO-18).

From `shared/authentication/src/lib/services/token-renewal-coordinator.ts`:

```typescript
if (this.pendingRenewal?.generation === generation) {
  return this.pendingRenewal.promise;
}
```

`AUTH_SESSION_GENERATION` is a request context tag set by the entry interceptor. `SKIP_AUTH` and `SKIP_AUTH_RETRY` disable eligibility. Method allowlist is currently GET and HEAD. Forced renewal has a 25-second strategy bound.

## Errors, fixes and verification

A burst of 401 responses can otherwise start parallel refreshes. Code checks whether the failed credential has already been replaced, shares the pending promise and requires a changed token before replay. A second downstream 401 surfaces rather than recursively repeating recovery. The code preserves current-session provider errors and abandons obsolete ones. These are source and spec-described failure modes. Exact original incident output is historical evidence unavailable. Relevant suites are `token-renewal-coordinator.spec.ts`, `auth-recovery.interceptor.spec.ts`, `auth-retry.policy.spec.ts` and `oidc-auth.strategy.spec.ts`. [Checkpoint verification](README.md#checkpoint-verification).

## Alternatives and production trade-offs

A global mutex is simpler and risks blocking newer sessions behind stale work. A keyed single-flight slot is cheap per shell and needs currency checks around independent async completions. Refreshing proactively smooths user latency but can still race SDK timers and increases IdP load. Sharing work across tabs would add event coordination and refresh ownership, not credential exchange. Mutation recovery requires explicit idempotency and backend deduplication contracts. Guard retry latency and monitor renewal joins, skip reasons and IdP traffic using bounded metadata.

## Interview preparation

### Foundational and advanced questions

1. **What is single-flight in this code?** Callers in one active auth generation share one pending provider renewal promise. Distinct generations do not join the same operation.
2. **How does a late 401 avoid another renewal?** The interceptor asks the facade for the current access token and compares it with the credential the request used. A changed current value can be used directly.
3. **Why register the promise before provider execution?** A later caller can join the slot even if the external provider callback reenters quickly. Deferred invocation ensures ownership is visible first.
4. **Why compare promise identity in cleanup?** A stale promise can finish after a new generation started its own renewal. Clearing blindly would remove the new owner's slot.
5. **Why restrict automatic recovery to GET and HEAD?** These methods are intended to be safe, and the client avoids silently replaying mutations. Server endpoints still need to honor HTTP method semantics.
6. **Which requests get recovery?** Trusted, eligible requests with app-managed bearer authorization and an attached generation can handle a 401 under the same current session.
7. **How many retries can this interceptor issue?** One. It calls its downstream chain for a replacement request from inside the first error handler.
8. **What happens if renewal returns the same token?** The interceptor surfaces the original 401. It requires a changed credential before replaying.
9. **What causes `AUTH_SESSION_CHANGED`?** The captured generation differs or authentication is no longer active at a checked boundary.
10. **What is different about refresh actor and request actor?** The coordinator owns one SDK renewal. Each independent HTTP subscriber owns its initial request and its eligible retry.

### Principal Engineer scenarios

1. **Two hundred GETs all receive 401. What loads remain?** One shared provider refresh per active shell generation under the same burst, plus up to one replay per eligible request. Control concurrency upstream if the API cannot absorb replay volume.
2. **A new user signs in while old refresh resolves. What must hold?** Old waiters fail their generation checks. Old completion cannot attach a valid new-session token or clear the new slot.
3. **The token server is slow at p99. How do you tune timeout?** Baseline actual provider latency and UI budgets, then set a bounded renewal timeout and measure user-visible timeouts. Avoid creating a retry storm through overly short deadlines.
4. **Sales asks to auto-retry order submission. What review is needed?** Require server-side idempotency, stable keys, durable outcome lookup and explicit behavior across session changes. Today's policy intentionally excludes mutation replay.
5. **An at-least-once backend mishandles even GET. How would you respond?** Review API contract and move side effects to mutation endpoints. Disable automatic retry for the affected request through contextual policy while correcting semantics.
6. **Two tabs trigger rotation conflicts. What would you build?** Measure occurrence and confirm provider policy. Evaluate bounded tab-leader coordination or BFF ownership, with tests for tab crashes and leader changes.
7. **A canceled subscriber leaves refresh running. Is that always waste?** It may serve other requests and update SDK state. Define per-subscriber cancellation separately from ownership invalidation.
8. **You see `invalid_grant` after a browser timer fired. How do you attribute it?** Identify whether the observed request is an exact trusted refresh POST, then compare SDK timer and recovery entry timing with safe lifecycle metadata.
9. **Backend 401 reflects disabled account, then retry also 401s. What should the client do?** Propagate the terminal error once, and defer global session expiry to provider evidence or policy designed for account disablement.
10. **What metrics demonstrate value after rollout?** Track refresh attempts per active session and triggering 401s, join rate, successful recovery rate, replay latency and terminal failures. Exclude credentials and URLs with user data.

### Follow-up and cross-questions

1. **Can a mutex alone prevent cross-user replay?** Serialization limits simultaneous work. Session and request generations establish which user may consume a result.
2. **Is one renewal per browser guaranteed?** The slot lives in one application instance and covers the application-triggered path. Tabs and SDK internal renewal are separate scopes.
3. **What would a timeout circuit breaker change?** It could reduce provider load under repeated outages, with risk of blocking recoverable requests. Define half-open ownership and safe cooldown telemetry.
4. **Can retry use a stale Context?** The original context carries generation. Each retry validates current ownership immediately before the downstream reissue.
5. **Where would you place HTTP cache invalidation?** Authenticated cache ownership belongs to a current user and tenant scope. Tie invalidation to generation changes and permission-aware server policies.
