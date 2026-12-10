# OAuth 2.0, OpenID Connect and Authorization Code Flow with PKCE

**Status — implemented.** Current installed-SDK and controlled-browser results are in the checkpoint verification ledger. CO-16 records an earlier live-provider exercise. This page describes the public browser flow and the checkpoint's validation boundary. Authorization at backend APIs and standalone remote auth have separate obligations.

## Requirements and design

CommerceOps operators need identity federation through a public SPA and safe access to hosted commerce resources. Initial authorization must resist stale or unrelated callback consumption. The browser must only return to permitted local destinations from an authenticated transaction. Errors should leave no reusable auth evidence or sensitive browser diagnostics.

Functional requirements include code-only callback at the configured redirect, PKCE, state comparison, identity validation, a bounded callback operation, and cancellation of obsolete session operations. Non-functional requirements include distinct token responsibilities, careful diagnostics, SDK version-aware verification, and failure behavior preserving browser routing and application invariants.

**High-level design**

```text
Operator → Browser OAuth public client → Authorization server / OIDC provider
Browser client → Resource server via trusted API policy
OIDC strategy → AuthFacade and shell navigation coordinator
```

**Low-level design**

```text
AuthFacade.login → OidcAuthStrategy → generate/register state and bind destination
SDK authorize → authorize endpoint with PKCE challenge
Callback parser → state check → SDK checkAuth → code exchange and token validation
SDK events + persisted exchange state + validated claims → callback evidence
Coordinator → validate generation, consume bound return URL → protected route
```

**Authorization sequence**

```text
Shell → SDK: register transaction and start authorization
SDK → Keycloak: request code with public client, redirect, state and S256 challenge
Keycloak → Browser: redirect to configured callback with code and state
Shell → SDK: accept only the registered callback transaction
SDK → Keycloak: exchange code with original verifier
SDK → Strategy: successful validation event, then callback-completion event
Strategy → Shell: expose callback evidence for the current generation
```

## Implementation and evidence

1. `6dc6ffd` introduced `angular-auth-oidc-client` at exact version `22.0.3`, typed auth config, provider strategy and claim validation.
2. The working-tree OIDC config maps code response type, enables redirect URL checking and refresh-token renewal, and disables SDK output that could contain callback or token data.
3. The strategy generates and registers state, binds the validated destination, delegates authorization and uses the parser to distinguish ordinary session checks from explicit callbacks.
4. For an explicit callback it checks registered SDK state before exchange, then corroborates the actual callback with the expected validation and completion observations, the response config and SDK-recorded state. Runtime claim validation plus issuer/subject consistency are required before accepting the resulting application state.
5. The installed-SDK spec exercises PKCE parameter forwarding, rejected exchange, early state mismatch and evidence only after SDK token validation. The shell Playwright test uses a routed provider fixture and verifies the actual browser-driven redirect and verifier challenge. Prior real-provider evidence is in CO-16.

Runtime excerpt from `oidc-config.mapper.ts`:

```ts
scope: config.scopes.join(' '),
responseType: 'code',
checkRedirectUrlWhenCheckingIfIsCallback: true,
// SDK logs can include callback URLs, transport errors, and token responses.
logLevel: LogLevel.None,
```

| Path                                                                 | Responsibility                                                   |
| -------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `shared/authentication/src/lib/mappers/oidc-config.mapper.ts`        | SDK code-flow, scopes, discovery, issuer and renewal flags       |
| `shared/authentication/src/lib/strategies/oidc-auth.strategy.ts`     | Transaction ownership, delegation and evidence checks            |
| `shared/authentication/src/lib/utils/auth-callback.parser.ts`        | Exact endpoint and callback parameter validation                 |
| `shared/authentication/src/lib/strategies/oidc-callback.sdk.spec.ts` | Installed SDK protocol regression with controlled HTTP transport |
| `commerceops-shell-e2e/src/example.spec.ts`                          | Browser flow with synthetic public client and remote composition |
| `shared/authentication/README.md`                                    | Cumulative callback evidence and trade-offs                      |

## Verification, root causes and alternatives

The installed-SDK tests reproduce a failed exchange and mismatched state as expected synthetic outcomes. The cumulative README describes a prior ambiguity: a successful SDK response can represent a cached session, which is insufficient to restore a transaction-bound destination. The current fix requires explicit SDK validation/callback evidence associated with the captured transaction and generation. Historical evidence unavailable for original runtime incident logs and early identity provisioning commands. See [checkpoint verification](README.md#checkpoint-verification) for actual local commands and counts, and [CO-16 manual evidence](https://kritisuman.atlassian.net/browse/CO-16?focusedCommentId=10002) for the historic provider exercise.

Implicit delivery places token material in front-channel responses and has poor fit for a public SPA. Code plus PKCE keeps exchange in a separate request and binds the code to the originating browser transaction. A backend-for-frontend can hold provider tokens server-side and issue an HttpOnly application cookie, reducing browser token exposure while introducing state, CSRF protections, server infrastructure and operations. The SDK owns protocol operations such as signature and nonce checks; CommerceOps adds app-specific evidence and navigation logic. Each adjacent boundary still needs its own policy and verification.

[CO-14](https://kritisuman.atlassian.net/browse/CO-14) · [CO-15](https://kritisuman.atlassian.net/browse/CO-15) · [CO-16](https://kritisuman.atlassian.net/browse/CO-16) · [OIDC lifecycle foundation](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd)

## Foundational and advanced interview questions

1. **How are OAuth and OpenID Connect related?** OAuth defines delegated authorization. OIDC layers interoperable identity and authentication semantics on it, including an ID token and issuer metadata.
2. **What is the difference between ID and access tokens?** The ID token describes an authentication event for the client. The access token grants protected resource access within issuer, audience and policy constraints.
3. **Why use an authorization code?** It is an intermediate result exchanged under expected transaction constraints. Browsers receive the code via redirect and obtain tokens through the token endpoint.
4. **What does PKCE bind?** The initial challenge commits to a verifier. The token endpoint verifies that the request redeeming the code possesses the original verifier.
5. **What problem does state address?** It correlates a callback to the browser transaction that initiated it. CommerceOps also binds the intended route to that same transaction.
6. **What problem does nonce address?** It binds the identity assertion to the authentication request. SDK token validation uses the nonce expected for that transaction.
7. **Why check the issuer?** Token acceptance depends on a specific trusted authority. An otherwise valid token from the wrong realm cannot establish this application's session.
8. **Why keep a sample provider in tests?** Deterministic redirects, state, nonce and PKCE assertions provide browser and protocol evidence without depending on provider availability.
9. **Why is a successful SDK response insufficient callback evidence?** A passive session can also be authenticated. The app requires matching evidence that this callback completed under the active session before restoring a destination.
10. **Why only allow code in the query at one endpoint?** It establishes one interpretation shared between the app and SDK and narrows the input accepted for a sensitive transaction.

## Principal Engineer scenarios

1. **How do you handle stale callback parameters when the browser still has a session?** Require transaction and SDK evidence for any restoration, keep cached authentication separate from callback completion, and test that stale navigation never wins.
2. **How do you safely upgrade an SDK that changes callback event ordering?** Run installed-dependency integration against the upgrade, inspect the precise lifecycle contract and revise app evidence only after requirements remain satisfied.
3. **How do you handle issuer validation when a proxy rewrites the hostname?** Align canonical provider metadata, token issuer and browser configuration. Test issuer validation rather than disabling it for broad compatibility.
4. **How do you investigate a redirect flow that works with fixtures only?** Examine registered origins, redirect shape, provider realm policy and clock behavior through safe identifiers and exact endpoint checks. Add live smoke evidence for the approved environment.
5. **How do you respond to auth callback parameters appearing in telemetry?** Remove raw URL and upstream payloads from diagnostics, preserve stable error classification, inspect exposure and keep SDK logging disabled until safe emission is proven.
6. **How do you handle inconsistent subjects between ID and access tokens?** Reject the mapping as an inconsistent identity state and verify expected issuer/client behavior. Never synthesize an authenticated user from contradictory data.
7. **How do you prevent overlapping sign-in attempts from corrupting state?** Share one in-flight login operation, register one transaction and verify an obsolete result cannot restore a route or overwrite browser session state.
8. **How do you evaluate moving browser auth to a backend-for-frontend?** Compare XSS exposure, client UX, cookie and CSRF policy, service reliability and cost. Decide whether the security benefit justifies introducing server-side session ownership.
9. **How should the shell respond to provider errors from cancelled consent?** Classify it as a callback failure, clear the eligible transaction, avoid copying provider descriptions to user-visible output and offer a safe restart.
10. **How should browser reload during callback processing affect safe restoration?** Require an approved current transaction and verifiable exchange evidence on resumed processing. Preserve ordinary route/session restore separately and test replay attempts with controlled fixtures.

## Challenging follow-ups

1. **If state matches, is redirect restoration safe?** The callback might still fail or belong to a replaced session. Confirm successful SDK exchange evidence, application claims and session ownership before allowing restoration.
2. **Is PKCE a replacement for authenticating the user?** It binds the authorization code exchange to its initiating client instance. The provider still authenticates the operator using its own policies.
3. **Can an access token replace an ID token for displaying identity?** Use validated OIDC identity semantics for client session data and verify any combined claim contract. Resource tokens serve a different consumer and audience.
4. **Why correlate events with SDK configuration ID?** Events can be shared across configurations. Config identity, current callback lifecycle and persisted state together reduce mistaken association.
5. **Do valid OIDC tokens grant access to every domain feature?** They establish identity and potential claims. Application policy and independent backend authorization decide whether each operation is allowed.
