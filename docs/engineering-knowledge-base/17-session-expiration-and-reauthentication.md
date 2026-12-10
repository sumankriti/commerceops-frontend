# Session expiration and reauthentication

**Status** · Trusted refresh rejection classification, facade expiration and shell reauthentication dialog implemented. Real provider policy remains environment-specific. [Checkpoint verification](README.md#checkpoint-verification).

## Business and engineering requirements

Operators should receive a clear sign-in action when their session cannot be renewed and avoid unnecessary interactive logout during temporary network or provider failures. Functional requirements include trusted refresh-request recognition, terminal rejection classification, exact-generation state change, one prompt and safe login retry. Non-functional requirements include accessible modal behavior, no raw provider errors in user-facing text and preservation of useful request failures for callers.

## Architecture

### HLD

```text
Keycloak refresh HTTP failure → app pipeline classifier → AuthFacade → AuthStore
                                                                   → Shell dialog
Shell dialog → sign in again → AuthFacade → OIDC login
```

### LLD

```text
tokenRenewalFailureInterceptor
  configured endpoint + POST + one refresh grant → capture generation + auth
  classify exact 400 invalid_grant → expireSession(generation) → SESSION_EXPIRED
  preserve HTTP error to caller
SessionExpirationDialog
  status + local reauthentication flag → modal and duplicate-action gate
```

Sequence · An authenticated generation issues the refresh POST → provider rejects the refresh with trusted evidence → interceptor requests expiration for the captured generation → facade validates ownership and writes `SESSION_EXPIRED`, then invalidates outstanding work → dialog offers sign-in → login initiation is single-flight.

## Implementation chronology and repository references

1. `6dc6ffd` added the facade/store lifecycle foundation and OIDC strategy.
2. Checkpoint adds `shared/authentication/src/lib/classifiers/token-renewal-failure.classifier.ts` and `interceptors/token-renewal-failure.interceptor.ts`. `auth.facade.ts` owns expected-generation state mutation.
3. `commerceops-shell/src/app/core/auth/session-expiration-dialog/session-expiration-dialog.ts`, its template/styles and `app.html` provide the shell surface. Historical per-file edit times are unavailable. [Auth foundation commit](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) · [CO-16](https://kritisuman.atlassian.net/browse/CO-16) · [CO-19](https://kritisuman.atlassian.net/browse/CO-19).

From `shared/authentication/src/lib/interceptors/token-renewal-failure.interceptor.ts`:

```typescript
if (wasAuthenticated && failure === 'REAUTHENTICATION_REQUIRED') {
  facade.expireSession(generation);
}
```

The interceptor derives a Keycloak token endpoint from the OIDC authority and accepts exactly one refresh grant in the recognized form body. The classifier treats timeout, status 0, 408, 429 and 5xx as transient. A trusted endpoint HTTP 400 with `invalid_grant` requests reauthentication. Other shapes are unknown. Modal logic observes expiry, keeps the prompt through relevant login states and clears it when authentication, unauthenticated status or logout replaces that context.

## Errors, fixes and verification

The classification addresses two failure cases. Temporary outages should not terminate all users' sessions, and old refresh errors should not expire a newer user's session. The fix combines strict refresh request matching, trusted response context and generation-gated state transition. Tests are in `token-renewal-failure.classifier.spec.ts`, `token-renewal-failure.interceptor.spec.ts`, `auth.facade.spec.ts` and `session-expiration-dialog.spec.ts`. CO-16 comment 10002 reports 12 historical live manual scenarios. The original terminal output and per-scenario command logs are historical evidence unavailable. [CO-16 evidence](https://kritisuman.atlassian.net/browse/CO-16?focusedCommentId=10002) · [Checkpoint verification](README.md#checkpoint-verification).

## Alternatives and production trade-offs

Treating every 401 as global expiry gives a simpler UI but conflates business API errors and provider-session evidence. Provider event-only expiry avoids token endpoint coupling and needs verified event scope and semantics. A modal provides immediate recovery and interrupts work; a banner is less intrusive and may leave users unaware of protected actions failing. Real provider session revocation, idle lifetime, accessibility and multi-tab response must be validated in target environments. Preserve form data where authorized and design a reauthentication flow appropriate to the sensitivity of the page.

## Interview preparation

### Foundational and advanced questions

1. **What qualifies as reauthentication evidence?** A refresh request for the configured OIDC endpoint must yield an exact, trusted HTTP 400 `invalid_grant` failure with an initially authenticated generation.
2. **Why distinguish transient and terminal events?** Availability errors can clear without identity changes. Prompting all operators due to rate limiting or provider outage makes recovery worse.
3. **What does the facade do on expiration?** It validates expected ownership, transitions the store to `SESSION_EXPIRED` and advances its generation.
4. **Why preserve the original error?** Request callers and outer infrastructure still need the terminal cause classification. The state effect is additional and should not rewrite transport semantics.
5. **How does the dialog open?** It derives a computed flag from facade status and local reauthentication context, then uses the native dialog show/close APIs.
6. **Why is the sign-in button gated locally?** It checks local in-flight state and facade authentication status, complementing the facade promise guard and preventing duplicate UI actions.
7. **Why does an access-token expiry event differ from session expiration?** Short-lived access credentials can renew while the provider session remains valid. Expiry of one token is a normal lifecycle signal.
8. **How does schema validation reduce false expiry?** Exactly matching POST, endpoint, grant type, status and structured error prevents unrelated requests from modifying browser authentication state.
9. **What status clears dialog recovery context?** Authenticated, unauthenticated or logging out signals indicate the prior interactive recovery context is no longer in effect.
10. **Where is server-side expiry enforced?** Provider issuance and resource-server validation decide external acceptance. Shell UI expiration decides interactive browser behavior.

### Principal Engineer scenarios

1. **Keycloak returns 429 to many users. What should happen?** The classifier treats it as transient and preserves current session state. Investigate traffic bursts and protect the IdP without forcing all operators into login.
2. **Logout happens before `invalid_grant` returns. What result do you expect?** Facade rejects the expired operation's generation. The old error cannot alter the replacement or logged-out session.
3. **A gateway changes the token endpoint error URL. What needs verification?** Review effective endpoint and browser error shape. Add tested configuration support for the real provider contract before widening trust.
4. **Product wants a modal to preserve unpublished edits. How do you approach it?** Define which fields can be held locally and for how long, then revalidate authorization after sign-in before submitting anything.
5. **During IdP outage the dialog and global toast both show. What boundary do you inspect?** Trace whether errors were transient or terminal and map which component owns the end-user signal. Use safe de-duplication where both receive one event.
6. **Accessibility audit flags non-dismissable modal. What do you verify?** Keyboard focus, screen reader labels, available recovery actions and behavior for users unable to reauthenticate. Include actual browser assistive tech evidence.
7. **The provider introduces a new revocation response. What is rollout policy?** Verify vendor semantics and trusted request context, add classifier tests, observe sanitized outcome counters and canary before activating a global expiry transition.
8. **Remote auth login appears in a different window. What design concern emerges?** Shell state and popup lifecycle need verified correlation and cancellation. Prefer explicit host reauthentication contract before remote-owned flows.
9. **A backend business API reports `invalid_grant` in an error JSON. What prevents global expiry?** The interceptor matches the exact token endpoint and grant request shape first. A business route cannot enter that observer branch.
10. **What SLOs are useful for interactive recovery?** Time from trustworthy expiry detection to usable prompt, completion rate and safe retry failure categories, tracked without credentials or callback URLs.

### Follow-up and cross-questions

1. **Does the dialog prove successful reauthentication?** It shows current recovery state. Success requires the new session to pass provider and facade validation.
2. **Why capture `wasAuthenticated` before sending the HTTP request?** Initial anonymous or bootstrap refresh-like traffic should not invalidate a session that becomes active later.
3. **What should occur on a network response with status zero?** Classify as transient and retain current lifecycle state. Diagnose connectivity or CORS separately.
4. **Could an old API retry extend beyond session expiry?** Network work already dispatched can complete. Current-generation checks prevent new authenticated work with obsolete ownership.
5. **How should tests report live verification?** State exact environment and scenario outcomes from the run. Module tests and SDK fixtures verify their own scopes.
