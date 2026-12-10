# HTTP interceptors and trusted API validation

**Status** · Interceptor pipeline and trusted API checks implemented. The temporary HTTP integration route is experimental and has a loopback origin mismatch. [Checkpoint verification](README.md#checkpoint-verification).

## Business and engineering requirements

The shell needs authenticated requests to approved CommerceOps APIs, clear failure feedback and no bearer leakage to third parties. Functional requirements include opt-out, preservation of explicit caller authorization, generation tagging, selective refresh recovery and normalization of safe terminal errors. Non-functional requirements include boundary matching under URL encoding, minimal duplicated network work and redacted notifications.

## Architecture

### HLD

```text
Shell feature → Angular HttpClient pipeline → Trusted business API
        └→ Error notifications ← sanitized terminal outcomes
OIDC SDK traffic → same pipeline → trusted token endpoint observer → Keycloak
```

### LLD

```text
Outbound: globalError → tokenRenewalFailure → auth → authRecovery → network
Inbound:  network → authRecovery → auth → tokenRenewalFailure → globalError
Contract: trusted origin + slash-boundary path + allowed scheme + no URL userinfo
HttpContext: SKIP_AUTH, SKIP_AUTH_RETRY, AUTH_SESSION_GENERATION
```

Trusted request sequence · Opt-out/explicit authorization checks → URL parse and origin/path gate → capture generation → get token → verify current generation and active session → clone request with bearer and context → eligible 401 is handled by recovery.

## Implementation chronology and repository references

1. `6dc6ffd` supplied the root facade and access-token operation.
2. Checkpoint adds `shared/authentication/src/lib/validators/trusted-api-url.validator.ts`, `interceptors/auth.interceptor.ts` and the retry/expiration interceptors and tokens.
3. Checkpoint `shared/http-infrastructure/src/lib/interceptors/global-error.interceptor.ts` and classifier, event service and notification policy handle terminal failures. `commerceops-shell/src/app/app.config.ts` sets provider order and trust. [Auth foundation commit](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) · [CO-3](https://kritisuman.atlassian.net/browse/CO-3) · [CO-16](https://kritisuman.atlassian.net/browse/CO-16) · [CO-18](https://kritisuman.atlassian.net/browse/CO-18).

From `shared/authentication/src/lib/validators/trusted-api-url.validator.ts`:

```typescript
if (url.origin !== api.origin) {
  return false;
}

return url.pathname === prefix || url.pathname.startsWith(`${prefix}/`);
```

The validator accepts parsed HTTP(S) absolute URLs and rejects userinfo, malformed config and ambiguous encoded separators. Shell trust is exactly `http://localhost:3000` under `/api`. The diagnostic client calls `http://127.0.0.1:3000`, a distinct origin.

## Errors, fixes and verification

The source audit confirmed the temporary diagnostic's advertised trusted/recovery call does not match the current trust entry. This explains why interceptor behavior for that URL differs from its label. No fix was applied in the checkpoint pause. A future approved fix can align the client URL with the exact intended development origin, leaving the validator strict. `AUTH_SESSION_CHANGED` prevents obsolete request continuation. Source cases are covered in the trusted URL, entry auth, recovery, failure and HTTP-classifier suites. The parent ledger records the exact Nx invocations and results. Historical run transcripts for the mismatch are historical evidence unavailable. [Checkpoint verification](README.md#checkpoint-verification).

## Alternatives and production trade-offs

Feature-specific auth calls are explicit and duplicate trust policy. A shared pipeline enforces consistency and requires careful ordering and ownership. Path-prefix allowlisting on a shared origin is less isolated than a dedicated authenticated API origin. TLS, careful redirect handling, server token checks and CORS are complementary. Exact origin comparison can fail closed on localhost aliases, trusted proxy ports and deployment URL mistakes, so production configuration needs environment validation. Keep notifications debounced or grouped to reduce alert fatigue, and restrict dimensions to useful sanitized categories.

## Interview preparation

### Foundational and advanced questions

1. **What makes a URL trusted?** A parsed HTTP(S) absolute URL must match the configured origin exactly and the intended path boundary. Userinfo and encoded ambiguous path separators are rejected.
2. **Why include port in origin matching?** Different ports can host different applications and privileges. Matching only hostname can send a credential to an unintended service.
3. **Why require the slash boundary?** `/api` and `/api/products` are in scope. Prefix-only matching would also send credentials to a sibling path such as `/api-tools`.
4. **What does `SKIP_AUTH` do?** It bypasses automatic attachment and suppresses recovery when consumed by the retry policy. It supports intentionally public calls within an otherwise trusted origin.
5. **Why preserve explicit authorization?** A caller may need a different intended credential. The pipeline leaves that header in place and requires its own generation metadata for recovery.
6. **Why clone the HTTP context?** Angular context can be mutable. Copying entries into a new context lets the interceptor add generation ownership without altering the caller's request context.
7. **How is `localhost` different from `127.0.0.1`?** URL origin compares canonical host names and port, with both forms distinct for this policy even if they resolve to loopback.
8. **Where does the global error interceptor run?** It is the outer chain entry. It observes terminal outcomes after eligible recovery gets the chance to succeed.
9. **What does an unauthenticated trusted request do?** If there is no token and the generation remains current, the request continues without injected credentials. The API responds according to its server policy.
10. **Why enforce server authorization too?** The browser pipeline controls its own traffic. Server-side callers and any client with a direct API connection remain independent of shell behavior.

### Principal Engineer scenarios

1. **A deprecated test alias suddenly receives no bearer. What do you inspect?** Compare parsed origin and canonical path against config, check opt-out and explicit authorization, then inspect status and current generation with safe telemetry.
2. **A team requests wildcard subdomain trust. How do you review it?** Audit tenant and DNS ownership, service boundaries and audience. Prefer explicit or environment-generated exact origin entries with review and negative tests.
3. **The frontend uses relative URLs through a reverse proxy. What changes?** The validator currently expects absolute URLs. Design explicit origin resolution against a known trusted base and test cross-origin, encoded and proxy path cases.
4. **CORS errors appear after adding Authorization. What is the diagnosis?** Verify preflight and server CORS configuration for the intended app origin and header. Keep controlled allowlists instead of widening to arbitrary origins.
5. **A 401 retry succeeds yet error toast fires. What ordering matters?** Trace chain registration and ensure the outer error interceptor observes the final result. Test recovery success with notification subscribers.
6. **A diagnostic route should be excluded from the production bundle. What do you review?** Its route registration as well as source and build replacements. A protected route is still bundled if unconditionally registered.
7. **Auth-sensitive API fetches move into a remote. What is ownership?** Decide whether it should consume host-configured HTTP infrastructure. Exercise DI and shared library linkage so policies are preserved during remote mounting.
8. **A third-party SDK sets an Authorization header for an untrusted endpoint. What does CommerceOps own?** The interceptor will not inject its own token. Third-party requests need separate SDK credential, CORS and allowlist review.
9. **A path encoding rule breaks a valid product lookup. How does policy evolve?** Confirm URL parsing across browser, gateway and framework. Introduce a specific canonical route with contract tests across layers, keeping ambiguous decoding out of the trust scope.
10. **An error reporter wants whole response bodies. What safe content serves debugging?** Emit sanitized endpoint categories, statuses, durations and correlation IDs. Avoid tokens, request/response payload material and user-sensitive values.

### Follow-up and cross-questions

1. **Can a trusted origin redirect elsewhere?** A redirect introduces a new destination boundary. Review browser and server behavior as part of deployment and keep auth endpoints and APIs tightly scoped.
2. **Does a 403 get token-renewal recovery?** The recovery implementation selects 401 and eligible request conditions. A 403 is usually an authorization outcome requiring different treatment.
3. **Why compare origin before path?** Path information alone carries no host authority. The exact transport/host/port expectation is a first gate.
4. **What happens when the caller supplies both opt-out and a header?** The interceptor bypass leaves the explicit header untouched. Caller ownership and review still apply.
5. **Does testing a trusted URL prove real API authorization?** It proves credential attachment decisions. Resource-server tests must cover issuer, audience and entitlement enforcement.
