# Authentication callback validation and transaction state

**Status** · Transaction-bound callback evidence implemented. CO-14 is historically Done. SDK-specific fixture validation, browser coverage and live environment evidence have distinct scopes. [Checkpoint verification](README.md#checkpoint-verification).

## Business and engineering requirements

After a successful identity-provider redirect, CommerceOps should restore an eligible deep link only when that redirect established the current session. Functional requirements include parsing the callback at the exact configured endpoint, transaction binding, SDK validation evidence and one-time return URL consumption. Security and reliability requirements include fail-closed ambiguity handling, stale result rejection, sanitized logging and no additional network request to inspect exchange state.

## Architecture

### HLD

```text
Browser callback → parser + OIDC strategy → SDK code exchange ↔ Keycloak
                         └→ immediate validation + transaction proof
AuthFacade generation gate → AuthNavigationCoordinator → consume return URL → Router
```

### LLD

```text
parseAuthCallback → NONE | INVALID | ERROR | AUTHORIZATION_CODE(state)
OIDC strategy → SDK.getState matches transaction
  checkAuth(callback URL) → current non-renewal validation event + stsCallback$
  getAuthenticationResult(configId).state matches transaction + valid app claims
  in-memory validatedCallback(state, generation)
Facade checks session → coordinator restores one matching return URL
```

Sequence · Before redirect, strategy creates transaction state with browser crypto and sets it in the SDK. After redirect, parser confirms structural eligibility and registered SDK state. The SDK exchanges with PKCE and validates protocol output. Strategy requires successful current-config evidence and recorded state. Coordinator captures the callback before SDK history cleanup and consumes the destination only for the current generation.

## Implementation chronology and repository references

1. `6dc6ffd` introduced the strategy, facade and SDK dependency. [Auth foundation commit](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd).
2. Step 10.2.21.4.12 adds `shared/authentication/src/lib/utils/auth-callback.parser.ts` and `auth-transaction-state.ts`, strategy evidence, facade assertion and shell coordinator wiring. `shared/authentication/README.md` describes the evidence sequence.
3. `shared/authentication/src/lib/strategies/oidc-callback.sdk.spec.ts` tests installed `angular-auth-oidc-client` behavior with local fixtures and Angular HTTP testing. CO-14 comment 10000 reports 864 historical tests. [CO-14 evidence](https://kritisuman.atlassian.net/browse/CO-14?focusedCommentId=10000).

From `shared/authentication/src/lib/utils/auth-transaction-state.ts`:

```typescript
const STATE_BYTE_LENGTH = 32;

export function createAuthTransactionState(): string {
  const bytes = new Uint8Array(STATE_BYTE_LENGTH);

  globalThis.crypto.getRandomValues(bytes);

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}
```

The callback parser reconciles query values with the SDK's raw decoding, and rejects duplicate recognized fields, fragments, encoded ambiguity and token-bearing responses. The local redirect URL is the shell root origin/path. SDK mapper uses code flow and logging disabled. The SDK dependency resolved in the repository is version 22.0.3. The coordinator requires in-memory evidence for the relevant strategy and facade session and uses `/auth-error` on failed callback handling.

## Errors, fixes and verification

A normal cached SDK session can return authenticated when callback proof is absent. The fix requires validation during the active check, returned configuration match, callback completion event and recorded exchange-state equality before accepting a return URL. Replayed previous SDK events and renewal events are ignored for proof. Other fixtures cover malformed callbacks and state lifecycle, including generation changes. Historical exact commands and original unredacted errors are historical evidence unavailable for this page. Historical Jira test counts and fresh Nx output are separate records. [CO-14 evidence](https://kritisuman.atlassian.net/browse/CO-14?focusedCommentId=10000) · [Checkpoint verification](README.md#checkpoint-verification).

## Alternatives and production trade-offs

Trusting a single SDK boolean is simpler and leaves cached-versus-new-session provenance ambiguous. The current evidence chain binds a browser intent without repeating exchange and couples to observed SDK event ordering. A dedicated callback route narrows route ambiguity and requires matching environment registration and deep-link migration. A BFF callback could keep protocol artifacts server-side while adding server/session operating cost. Validate SDK upgrades, configuration isolation, browser history behavior and release diagnostics. Keep links and code examples scrubbed of real callback query data.

## Interview preparation

### Foundational and advanced questions

1. **What is the purpose of callback state?** It correlates the redirect with a previously initiated browser transaction. The strategy checks the registered state and the state recorded in the exchanged authentication result.
2. **What is PKCE's role?** The SDK proves continuity between authorization request and token exchange via verifier/challenge. Transaction state and PKCE address different protocol bindings.
3. **Why test origin and path before recognizing a callback?** Ordinary deep links might contain names such as `code`. Only the configured endpoint receives explicit callback interpretation.
4. **Why reject fragments and duplicate response fields?** The supported flow consumes a query response with an unambiguous field interpretation. Differing parser interpretations can break protocol and logging assumptions.
5. **How much randomness is generated for state?** The helper draws 32 bytes via browser cryptography and renders 64 lowercase hexadecimal characters.
6. **Why is SDK authenticated status insufficient?** It can indicate a restored cached session. A callback must independently demonstrate that the current flow performed and validated a new exchange.
7. **How is the SDK's replaying event stream handled?** Subscription starts before the active callback check, and evidence is collected only during that check with the relevant type and config.
8. **Where does the return destination get applied?** The shell coordinator consumes it after facade callback evidence succeeds in the current generation and checks session ownership before navigation.
9. **Why disable SDK logging?** SDK logs can include callback URLs, token responses and transport errors. The app can expose safe error codes and timing independently.
10. **Does the parser perform token validation?** Parsing establishes supported input shape and transaction eligibility. The SDK owns protocol exchange, PKCE, nonce and token validation.

### Principal Engineer scenarios

1. **A valid cached session appears after a malformed redirect. What should users see?** Callback handling should reject the failed evidence, clear transaction-bound return intent and show the safe error route.
2. **A library update changes event order. How do you deploy safely?** Pin dependency behavior, run installed-SDK integration cases and browser smoke, and review the evidence chain before upgrading or relaxing any assumption.
3. **A maliciously malformed query causes different decoded values in app and SDK parsers. What is the defensive requirement?** Require a consistent query-only interpretation before passing the captured URL into SDK callback processing.
4. **A cross-configuration event arrives during authentication. What prevents accidental acceptance?** Evidence must match the configuration returned by the active check and the exact recorded transaction state.
5. **Logout happens after exchange but before scheduling navigation. What guards the route?** Both strategy and facade checks tie evidence to current ownership. The pending navigation carries the facade generation before execution.
6. **A deployment changes the root redirect URL to a subpath. Which controls need updating?** Update provider registration, app config, observed origin/path checks, passive check behavior, router history tests and any allowed return destinations.
7. **Operators want better visibility into failed callbacks. What telemetry serves them?** Track bounded result categories and timings for parse, registered-state check, SDK validation and navigation. Exclude all raw callback and token values.
8. **An SDK event reports renewal as successful while callback starts. Why is this dangerous?** Renewal cannot prove a fresh login transaction. Capture non-renewal event type/context and require exchange-specific evidence.
9. **A test passes only when a callback query is replayed from storage. What do you change?** Use local synthetic inputs and controlled SDK/HTTP fixtures to assert one-time transaction validation. Add browser tests for back/refresh behavior without storing real callback data.
10. **How do you migrate to a backend-owned callback?** Move protocol processing and evidence to a server-side session transaction, preserve validated browser return intent and deploy with CSRF/session fixation protections and rollback.

### Follow-up and cross-questions

1. **Can valid callback evidence be trusted indefinitely?** It is in memory for the owning session generation. Logout and generation change clear it.
2. **Why does the strategy read SDK exchange state after validation?** It correlates the processed exchange with the current transaction without a second network request.
3. **Is the return URL allowed because its state matches?** State identifies ownership. The destination still needs normalization, allowlisting and one-time storage semantics.
4. **Can an AuthFacade consumer reconstruct a raw callback from events?** The exposed proof method returns a boolean for a supplied transaction. Lifecycle events carry only safe categories.
5. **What evidence covers actual browser/provider behavior?** A controlled real IdP run with sanitized scenario outcomes complements SDK fixtures. CO-16 records historical live scenarios separately.
