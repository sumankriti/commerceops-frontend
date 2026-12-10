# AuthStore and AuthFacade architecture

**Status** · Signal-backed state and facade implemented. Cross-tab state ownership and remote session sharing are pending. [Checkpoint verification](README.md#checkpoint-verification).

## Business and engineering requirements

Shell UI, guards and HTTP callers need a coherent session view under overlapping login, logout and token calls. Functional requirements include typed lifecycle transitions, immutable user data, reactive role/permission selectors and deduplicated operations. Reliability requires stale work to lose authority. Performance requires cheap synchronous reads and no polling for already available state.

## Architecture

### HLD

```text
Shell UI / guard / HTTP → AuthFacade ⇄ AuthStrategy
                               ↓
                           AuthStore → computed state, user, roles, permissions
```

### LLD

```text
AuthStore._state writable signal
  transition() → canTransition → toImmutableAuthState → atomic set
  state/status/currentUser → computed lifecycle and authorization selectors
AuthFacade
  initializationPromise / loginPromise / logoutPromise
  operationGeneration → validate ownership before and after provider effects
```

Sequence · Caller begins initialization → facade reserves the promise and generation → store transitions to `INITIALIZING` → strategy resolves → facade verifies ownership → store commits the immutable result → consumers recompute.

## Implementation chronology and repository references

1. `6dc6ffd` introduced `shared/authentication/src/lib/store/auth.store.ts`, `constants/auth-transitions.constants.ts` and `validators/auth-transition.validator.ts`.
2. The foundation added the facade at `shared/authentication/src/lib/facade/auth.facade.ts`. Its transition orchestration and promise identity cleanup sit above provider operations.
3. Checkpoint edits exposed callback evidence and guarded refresh/expiration. Exact per-edit chronology is historical evidence unavailable. [Auth foundation commit](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) · [CO-3](https://kritisuman.atlassian.net/browse/CO-3) · [CO-14](https://kritisuman.atlassian.net/browse/CO-14) · [CO-17](https://kritisuman.atlassian.net/browse/CO-17).

From `shared/authentication/src/lib/store/auth.store.ts`:

```typescript
readonly currentUser = computed<AuthUser | null>(() => {
  const state = this.state();

  return state.status === 'AUTHENTICATED'
    ? state.user
    : null;
});
```

The store starts from `INITIAL_AUTH_STATE`. The state union contains `INITIALIZING`, `UNAUTHENTICATED`, `AUTHENTICATING`, `AUTHENTICATED`, `LOGGING_OUT`, `SESSION_EXPIRED` and `ERROR`. User-derived selectors supply empty immutable arrays where there is no authenticated user. Identical status-only transitions are idempotent. The same-status authenticated and error cases reject replacement.

## Errors, fixes and verification

The specs cover invalid transitions and late completion around logout. The fix is centralized transition validation and owner checks before any accepted result commits. Provider-call history and earlier error output are historical evidence unavailable. Relevant tests include `auth.store.spec.ts`, `auth.facade.spec.ts`, `auth-transition.validator.spec.ts` and immutable state/user specs. The README records `nx test authentication`. The parent records observed audit commands and totals. [Checkpoint verification](README.md#checkpoint-verification).

## Alternatives and production trade-offs

A plain service exposes less ceremony and invites ad hoc state mutation. RxJS state streams work well for complex event pipelines. Signals suit synchronous selectors used by components and guards. NgRx offers tooling and explicit event history at an added abstraction and maintenance cost. The existing same-state payload rule prevents accidental replacement and also makes deliberate authenticated-to-authenticated claim updates a separate design issue. If added, one atomic claim update and a tested revocation model are required. Diagnostics should record transition type and reason enums, with no tokens or identity details. Scope beyond one shell instance adds coordination and support cost.

## Interview preparation

### Foundational and advanced questions

1. **Why split the store and facade?** The store is a synchronous lifecycle authority. The facade coordinates asynchronous provider effects and decides when a result may update state.
2. **Why model state as a discriminated union?** Callers must narrow status before reading user or error payloads. The type avoids contradictory combinations of booleans.
3. **What does a computed selector guarantee?** It derives data from current dependencies and invalidates on their change. Reactive components can subscribe to selected state with no independent copy.
4. **How does the store commit atomically?** It validates one transition, converts the next state into an immutable snapshot and updates a single signal.
5. **Why does logout remove authenticated app state before SDK completion?** The app must gate token access and authorization immediately. Waiting for provider network completion leaves the old session usable.
6. **Why use both identity and generation checks?** Generation identifies session authority. Promise identity ensures an older completion cannot clear a newer operation's pending slot.
7. **What does `currentUser` expose while logging out?** It returns null because the current state is no longer `AUTHENTICATED`. Downstream roles and permissions consequently become empty.
8. **Why keep `AUTHENTICATED` and `ERROR` same-state changes special?** They carry payloads, so treating them as successful idempotent commands hides differences. A controlled transition is needed to replace their data.
9. **How is session expiry made visible to UI?** The facade asks the store to enter `SESSION_EXPIRED` for an expected generation. Consumers read status and derived signals.
10. **What would a read-only token selector change?** Any component could bind or log a bearer value. Dedicated asynchronous methods keep token access narrow and allow before/after ownership checks.

### Principal Engineer scenarios

1. **Logout completes before initialization. What would you assert?** Simulate delayed strategy initialization and complete logout first. The old result must never restore the user, claims or access token.
2. **A real-time entitlement update arrives for the current session. How would you design support?** Start with a proposed explicit claim snapshot update, validate tenant/generation/provenance, preserve atomicity and cover route and API effects when permission changes.
3. **A service caches roles from bootstrap and authorization looks stale. What do you fix?** Move consumers onto reactive selectors and remove their local cache. Confirm false/empty values during logout and verify claim updates through the owning store.
4. **The shell re-renders frequently. What would you measure?** Profile selector invalidations and component render times. Keep derivations pure and scoped to consumed state before adding memoization or global stores.
5. **A click launches two login operations in the same event loop. What ensures safety?** Register the operation slot before calling the external strategy. Callers share the promise and the state transition occurs once.
6. **A developer wants NgRx for all authentication. How do you decide?** Inventory coordination complexity, observability and team familiarity. Current single-store state is compact. If adopting events, maintain the same generation and sensitive-state invariants.
7. **A second browser tab logs out. What does this architecture guarantee?** Root state and promises operate within one tab. Cross-tab invalidation requires owned signed-out events or provider coordination plus clear race tests.
8. **An Analytics team asks for auth-state snapshots. What telemetry do you expose?** Use bounded status transitions and durations. Strip user identifiers, roles where sensitive, callback URLs and all credentials by construction.
9. **A timeout makes state remain in a loading view. How do you triage?** Trace current generation and whether a provider promise settles within its bound. Verify transition result, promise cleanup and the intended error surface.
10. **A remote independently loads its own store instance. What is the failure?** UI and permissions can diverge from the shell. Verify federation ownership and give the remote an injected host session view before building per-remote adapters.

### Follow-up and cross-questions

1. **Why not expose a facade setter for arbitrary state?** It bypasses use-case ownership and complicates every asynchronous invariant. Named operations let callers express permitted intent.
2. **Does freezing one object guarantee nested immutability?** Only if nested data is independently copied and frozen. CommerceOps has separate state and user immutability helpers and tests.
3. **Can an immutable observable value become stale?** Yes. Consistency needs update authority and freshness bounds, in addition to a frozen snapshot.
4. **Could a new strategy safely skip refresh?** The contract still needs deterministic failure or absence semantics. Consumers must decide whether to replay, surface the original error or reauthenticate.
5. **Where would you test current-session claim updates?** At store transition, facade acceptance, guard/monitor reaction and API authorization boundaries, using one controllable claim revision.
