# Authentication initialization, login and logout

**Status** · Application lifecycle integration implemented. CO-16 records historical live Keycloak verification. [CO-16](https://kritisuman.atlassian.net/browse/CO-16) · [Checkpoint verification](README.md#checkpoint-verification).

## Business and engineering requirements

On a cold start, CommerceOps should restore a valid session or show login predictably. Login should make one provider redirect and preserve an eligible deep link. Logout should clear app-side authorization immediately and complete provider cleanup safely. Functional requirements include public login/error routes and protected shell initialization gating. Non-functional requirements include bounded waits, deduplicated operations, generation isolation and redacted failure states.

## Architecture

### HLD

```text
Angular shell bootstrap → AuthNavigationCoordinator → AuthFacade → OidcAuthStrategy
                                                              └→ AuthStore
Login page / header → AuthFacade → provider redirect or logout
Bootstrap completes → coordinator selects safe explicit destination → Router
```

### LLD

```text
app.config provideAppInitializer → coordinator.initialize()
App.ngOnInit → coordinator.navigateAfterBootstrap()
App route guards → facade status, active generation
Login → validate/stage return URL → facade.login() → strategy.login()
Header → facade.logout() → strategy.logout() → login route when signed out
```

Cold-start sequence · Browser opens shell → initializer captures location → facade reserves initialization → strategy checks SDK current session or supported callback → coordinator prepares generation-bound destination → router completes initial navigation → coordinator navigates when applicable.

Logout sequence · UI requests logout → facade stores promise and progresses to `LOGGING_OUT` → prior async work loses ownership → provider handles logout → final app state follows current operation. Duplicate callers reuse the same promise.

## Implementation chronology and repository references

1. `6dc6ffd` introduced provider-level and facade lifecycle methods, including state isolation from Angular components.
2. The checkpoint adds `commerceops-shell/src/app/app.config.ts` bootstrap registration, `app.ts` post-bootstrap handoff and `core/auth/auth-navigation-coordinator/auth-navigation-coordinator.ts` orchestration.
3. The shell integrates `pages/login/login.ts` and `core/layout/header.ts`. Exact dates for uncommitted changes are historical evidence unavailable. [Auth foundation commit](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) · [CO-14](https://kritisuman.atlassian.net/browse/CO-14) · [CO-15](https://kritisuman.atlassian.net/browse/CO-15) · [CO-16](https://kritisuman.atlassian.net/browse/CO-16) · [CO-18](https://kritisuman.atlassian.net/browse/CO-18).

From `commerceops-shell/src/app/app.config.ts`:

```typescript
provideAppInitializer(() => {
  const coordinator = inject(
    AuthNavigationCoordinator,
  );

  return coordinator.initialize();
}),
```

Timeout configuration in `shared/authentication/src/lib/constants/auth-timeout.constants.ts` includes 15 seconds for initialization, five seconds for token extraction and 10 seconds for logout. Shell route guards distinguish initialization, missing/expired session, failures and login/logout in progress. The local IdP config needs matching client redirects in a real realm.

## Errors, fixes and verification

Regression cases include login while initializing, duplicate logout and a provider result arriving after logout. Source records `AUTH_INITIALIZATION_IN_PROGRESS` and `AUTH_LOGOUT_IN_PROGRESS` as safe errors. Facade promise slots and generation invalidation prevent duplicate protocol side effects and obsolete state application. Original CLI commands and operational transcripts are historical evidence unavailable. Auth and shell tests cover the facade, strategy, coordinator, login, header and routes. The auth README records `nx test authentication`. Jira reports 12 real-Keycloak scenarios from the previous milestone. [CO-16 evidence](https://kritisuman.atlassian.net/browse/CO-16?focusedCommentId=10002) · [Checkpoint verification](README.md#checkpoint-verification).

## Alternatives and production trade-offs

Eager initialization provides deterministic route decisions and adds cold-start delay. Route-local lazy initialization can improve public-route startup and needs a single stable initialization owner. Centralized login/logout simplifies policy and can couple all routes to the IdP. Instrument redacted bootstrap duration, timeout, callback result class and logout outcome. A BFF could restore via an app session endpoint and adds server availability, sticky-session or distributed storage decisions. Local logout and IdP SSO logout are separate operations with distinct failure modes and support requirements.

## Interview preparation

### Foundational and advanced questions

1. **What happens at Angular initialization?** The initializer awaits coordinator preparation, which calls the facade and evaluates callback context. The root App then invokes post-bootstrap navigation.
2. **Why use a navigation coordinator?** OIDC providers cannot know shell route policy or safe return destinations. The coordinator combines router lifecycle, callback evidence and storage.
3. **Why separate preparation from navigation?** Initial router state and root component activation have timing constraints. Waiting for the appropriate router state avoids competing redirects.
4. **What happens on a passive reload?** The strategy can restore a cached session through a sanitized SDK check. The coordinator preserves the current route absent callback-specific navigation.
5. **Why treat initialization, login and logout separately?** They have different side effects and deadlines. Initialization reads session state, login redirects, and logout invalidates current authority.
6. **Why guard direct URL entry?** Users can enter a link without following shell navigation. Route guards evaluate session state for browser history and address-bar navigation.
7. **What does a duplicate login caller receive?** While one initiation owns the slot, callers reuse its promise. During an already authenticating state the public facade avoids a second initiation.
8. **What value is cleared immediately on logout?** The state stops reporting an authenticated user and the generation advances. Outstanding completions lose authority even while provider logout is settling.
9. **What is the difference between anonymous and failed initialization?** Anonymous can be expected and allow a login prompt. Errors route to an error page and should expose a safe category for diagnosis.
10. **Why use explicit redirect configuration?** The browser and provider must agree on allowed return endpoints. Exact registration reduces accidental environment or tenant redirects.

### Principal Engineer scenarios

1. **The IdP is slow and shell startup p95 spikes. What are your options?** Break down shell boot, SDK discovery/exchange and router wait. Evaluate cached session or lazy auth on public routes, then preserve guard deadlines and error visibility.
2. **Users see duplicate login redirects after double-click. How do you localize it?** Count login initiations and compare promise identity behavior, root injector instances and SDK calls. Test both same-turn and subsequent-click timing.
3. **A stale bootstrap restores a user after logout. What proves the fix?** Hold the provider's initialization promise, start logout, then resolve the old promise. Verify anonymous state and token denial throughout.
4. **The IdP logout endpoint times out. What support behavior matters?** Preserve local invalidation and communicate failure safely. Test re-entry and clarify whether the external SSO session could still authorize a future login.
5. **An OAuth failure page loops to login on deep-link entry. How do you stop it?** Ensure error/login routes are public and coordinator only applies an eligible pending destination once. Test the router sequence with a failing callback.
6. **A router navigation finishes while initialization is pending. What do you protect?** Guard checks must wait within their bound and capture the active generation. The coordinator should reject a pending navigation that becomes stale.
7. **An environment deploy changes the Keycloak realm URL. What do you verify?** Match issuer and client registration, exact redirect/logout URLs, TLS and browser origin. Run OIDC fixtures and a sanitised real-browser check in that target.
8. **A mobile browser restores a previous tab state. What regression cases matter?** Passive cached session restoration, expired sessions, stale transaction evidence and browser Back after redirect. Include real storage and visibility behavior in the browser matrix.
9. **A remote team wants to call SDK login directly. What interface does the host offer?** An app-level sign-in intent routed through the facade and shell coordinator, preserving one session lifecycle and eligible deep-link validation.
10. **How do you reduce on-call exposure from auth outage?** Use safe health categories, bounded startup waits and rollback-tested config. Track user-visible success and remediation time without logging any callback data.

### Follow-up and cross-questions

1. **Can public routes bypass all app initialization?** In the current shell, initialization starts globally. Making it lazy requires explicit cache, guard and router coordination changes.
2. **Does application bootstrap success prove browser login against live Keycloak?** It proves the local bootstrap path. A live identity environment requires separately captured start, redirect, callback and authenticated route evidence.
3. **Why does pending navigation carry a generation?** A valid destination associated with an old user should not be applied after logout or reauthentication.
4. **Is retrying logout always safe?** Local invalidation can be idempotent. Provider redirects, tabs and external sessions may alter results, so use controlled ownership and test the particular SDK behavior.
5. **Where can observability identify the failing boundary?** Emit safe phases for shell initialization, SDK check, claim mapping and router completion. Attach timings and a generated correlation identifier.
