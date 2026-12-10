# Access tokens, refresh tokens and token lifecycle

**Status** · SDK-backed access and refresh implemented. Successful renewal notification and propagation of renewed entitlement claims remain pending. [Checkpoint verification](README.md#checkpoint-verification).

## Business and engineering requirements

Operators should stay signed in during routine use while API credentials remain short-lived. The shell needs a current access token for intended APIs and one secure renewal path. Reliability requires deadlines and stale result rejection. Security requires keeping refresh credentials within the SDK/provider boundary and keeping bearer material out of UI state, observability and documentation.

## Architecture

### HLD

```text
User → Shell → AuthFacade → OIDC SDK ↔ Keycloak
                   └→ Access token → Trusted business API
OIDC SDK owns refresh credential, storage and renewal
```

### LLD

```text
AuthFacade → OidcAuthStrategy.getAccessToken → SDK access token lookup
AuthFacade → OidcAuthStrategy.refreshAccessToken → forceRefreshSession()
         → active generation + authenticated result + access token
PublicEventsService → sanitize lifecycle event names → lifecycleEvents$
```

Sequence · Client starts a trusted API request → facade checks active generation → strategy reads SDK token → both layers recheck ownership → interceptor attaches current access token. Renewals use SDK refresh, then expose a token only if the session is still current.

## Implementation chronology and repository references

1. `6dc6ffd` established the strategy and authentication lifecycle. `shared/authentication/src/lib/mappers/keycloak-user.mapper.ts` maps claims to a user snapshot separately from credentials.
2. Checkpoint `mappers/oidc-config.mapper.ts` configures Authorization Code, silent renewal with refresh tokens and a 30-second pre-expiry renewal window.
3. Checkpoint `strategies/oidc-auth.strategy.ts` implements bounded refresh, filters null or failed results and maps selected SDK event names. `contracts/auth-lifecycle-event.ts` declares lifecycle events. `handleAuthenticationResult` identifies renewal events. Emitting `TOKEN_RENEWED` is pending. [Auth foundation commit](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) · [CO-16](https://kritisuman.atlassian.net/browse/CO-16) · [CO-17](https://kritisuman.atlassian.net/browse/CO-17).

From `shared/authentication/src/lib/mappers/oidc-config.mapper.ts`:

```typescript
silentRenew: true,
useRefreshToken: true,
triggerAuthorizationResultEvent: true,
renewTimeBeforeTokenExpiresInSeconds: 30,
```

The library config defines 5,000 ms access-token retrieval and 25,000 ms forced renewal deadlines. SDK runtime storage and provider token lifetimes depend on effective environment configuration. The repo does not supply a verified realm export for deployment defaults.

## Errors, fixes and verification

Strategy tests exercise timeout, cancellation and provider response acceptance. A refresh with an error, missing access token or inactive ownership yields no token. Transport errors from the current operation propagate to the caller. The classifier distinguishes trusted refresh `invalid_grant` from transient failure. CO-16 comment 10002 reports 12 prior manual Keycloak scenarios. Provider logs, exact expiry settings for every environment and earlier CLI output are historical evidence unavailable. [CO-16 evidence](https://kritisuman.atlassian.net/browse/CO-16?focusedCommentId=10002) · [Checkpoint verification](README.md#checkpoint-verification).

## Alternatives and production trade-offs

Short access-token lifetimes reduce exposure and add renewal load. Refresh rotation restricts reuse and makes concurrency control essential. An SDK manages protocol details with version and browser-storage dependencies. A BFF can hold tokens server-side and adds cookie/CSRF, session storage and runtime cost. Login-time entitlements can become stale as permissions change. Define a claim-freshness signal and backend authorization independently before advertising instant revocation.

## Interview preparation

### Foundational and advanced questions

1. **What is an access token used for?** The client presents it to a resource server as a credential. CommerceOps attaches it only when the destination passes local trusted API validation.
2. **What is a refresh token used for?** The client presents it to the IdP token endpoint to obtain current credentials, subject to policy. It stays within SDK-managed renewal.
3. **What is the ID token for?** It supplies identity claims to the OIDC client. The API needs an access token with its own issuer, audience and permission checks.
4. **Why configure renewal before expiry?** It preserves valid credentials across small network delay and clock skew. A shorter pre-expiry interval decreases background refresh volume and narrows the margin.
5. **What does forced refresh return to CommerceOps?** The strategy returns a usable access token from an authenticated, error-free response if the current generation still owns the result.
6. **What makes refresh rotation concurrency-sensitive?** Simultaneous refreshes could submit the same predecessor credential and trigger invalid-grant or reuse policy. Same-generation single-flight reduces that risk.
7. **Why keep tokens out of the store?** Shared UI state can be rendered, cloned and inspected broadly. Access through a narrowly scoped strategy/facade method limits accidental exposure.
8. **What does `ACCESS_TOKEN_EXPIRED` mean?** It represents an SDK expiration notification. Session expiration and the need to interactively sign in require their own evidence.
9. **Does token renewal update RBAC immediately?** The current event handler identifies candidate renewals, with no emitted `TOKEN_RENEWED` or renewed AuthStore claim update shown. Backend authorization determines permissions on protected APIs.
10. **What protects access after logout starts?** The facade and strategy invalidate operation ownership and verify current state before and after SDK awaits.

### Principal Engineer scenarios

1. **The API's token lifetime changes from minutes to seconds. What review follows?** Model refresh request rate, network variance, active tabs, and server capacity. Align deadlines and pre-expiry policy with security goals before rollout.
2. **Background renewal works until Safari sleeps a tab. What browser cases matter?** Focus changes, timer throttling, network loss and a first request after expiry. Verify both SDK renewal and 401 recovery with controlled clocks.
3. **Refresh succeeds but access to products should be revoked. How do you close the gap?** Enforce fresh entitlement at the backend and design a generation-bound authenticated claim update in the shell. Run active-route monitor tests before claiming UI behavior.
4. **A token appears in application logs. What is the immediate action?** Stop the recording path, restrict access, invoke credential revocation procedures and replace sensitive telemetry with status codes and independent correlation IDs.
5. **An SDK upgrade starts returning access tokens with altered result timing. What gates the rollout?** Contract tests using the installed package, access/refresh race tests, safe browser E2E and a rollback-compatible release.
6. **Local code uses an ID token for API calls. What verification catches it?** Use backend audience/access-token validation and interceptor tests that stub different token classes. Make credential intent obvious in API method names.
7. **The IdP refresh endpoint returns 500. What client outcome protects availability?** Report a transient failure and avoid a global interactive logout. A later authorized request can recover after the backend returns.
8. **Large fleets renew at the same wall time. How would you reduce load?** Measure window distribution and active clients, introduce provider-compatible jitter or backoff where supported, and avoid changing security expiry semantics.
9. **Security requires tokens inaccessible to browser JavaScript. What designs fit?** Compare a BFF with HttpOnly cookies and BFF-held tokens to provider SDK options. Include CSRF, single-region outages, session consistency and operational ownership in the assessment.
10. **How do you document an expiring token incident safely?** Use phase, expiry relative duration, request category and sanitized classifier outcome. Treat all headers, credential payloads and raw callback inputs as restricted.

### Follow-up and cross-questions

1. **Can a credential be valid after local logout?** The server may still accept a previously issued token until expiry or revocation. Local generation protection governs subsequent browser work.
2. **Does sending a JWT imply the server checked every claim?** Backend validation configuration controls signature, issuer, audience, expiry and authorization. The shell cannot establish it by attaching a string.
3. **Can you infer the access-token duration from the 30-second setting?** No. The mapper setting is a pre-expiry window. The issuer config determines actual lifetime.
4. **Where are logout and refresh races simulated?** Strategy, facade, coordinator and interceptor specs use controlled asynchrony; a live browser run adds provider and storage behavior.
5. **How does lifecycle telemetry distinguish proof from suspicion?** Use explicit events derived from validated outcomes. A candidate SDK notification is insufficient to claim accepted renewal.
