# Authentication contracts and provider strategy pattern

**Status** · OIDC strategy and provider boundary implemented. LEGACY is a declared configuration variant and remains pending. [Checkpoint verification](README.md#checkpoint-verification).

## Business and engineering requirements

CommerceOps needs one login lifecycle for shell navigation, token access and future remotes. The functional contract must cover initialization, login, logout, access-token lookup, refresh and lifecycle events. The non-functional requirements are predictable dependency injection, typed configuration, bounded identity-provider dependencies and safe failure on an unsupported provider.

## Architecture

### HLD

```text
Shell bootstrap or UI → AuthFacade → AUTH_STRATEGY → OIDC SDK → Keycloak
                                   └→ AuthStore → read-only UI signals
```

### LLD

```text
AuthConfig = OidcAuthConfig | LegacyAuthConfig
  provideAuth(config)
    OIDC   → AUTH_CONFIG value + SDK providers + AUTH_STRATEGY useClass
    LEGACY → startup error
  OidcAuthStrategy → AuthState, token access, lifecycle notifications
```

Registration sequence · App calls `provideAuth(config)` → mapper produces SDK configuration → Angular builds environment providers → facade resolves the strategy token → SDK receives protocol operations. Callback proof is an optional contract method and the facade requires a positive assertion before return navigation.

## Implementation chronology and repository references

1. `6dc6ffd` introduced `contracts/auth-config.ts`, `contracts/auth-user.ts`, `contracts/auth-state.ts` and `contracts/auth-strategy.ts` under `shared/authentication/src/lib/`. The strategy owns provider effects and the facade consumes the abstraction.
2. `providers/auth.tokens.ts` defined the injection tokens. `providers/provide-auth.ts` maps the OIDC variant to Angular environment providers and explicitly rejects unsupported variants.
3. Checkpoint work expanded the strategy contract and barrel exports for renewal, lifecycle notifications and callback proof. Individual local edit dates are historical evidence unavailable. [Auth foundation commit](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) · [CO-3](https://kritisuman.atlassian.net/browse/CO-3) · [CO-14](https://kritisuman.atlassian.net/browse/CO-14) · [CO-18](https://kritisuman.atlassian.net/browse/CO-18).

From `shared/authentication/src/lib/contracts/auth-strategy.ts`:

```typescript
initialize(): Promise<AuthState>;
login(): Promise<void>;
logout(): Promise<void>;
getAccessToken(): Promise<string | null>;
refreshAccessToken(): Promise<string | null>;
hasValidatedCallback?(transactionState: string): boolean;
```

The shell's local configuration selects OIDC, tenant `commerceops` and public client ID `commerceops-shell`. Redirect and post-logout addresses are registered for the shell root. API credentials have no role in the browser provider configuration.

## Errors, fixes and verification

The OIDC/LEGACY switch raises `Legacy authentication is not implemented yet` for the unsupported variant. This is a verified source branch. An occurrence in an earlier run is historical evidence unavailable. Tests in `provide-auth.spec.ts` cover provider wiring and rejection. `oidc-config.mapper.spec.ts` exercises the concrete mapping. The auth README records `nx test authentication`. Original generation commands and standalone run results are historical evidence unavailable. The parent records observed audit commands and totals. [Checkpoint verification](README.md#checkpoint-verification).

## Alternatives and production trade-offs

Direct SDK injection is simpler initially and couples components, route guards and interceptors to the vendor. A provider strategy localizes incompatibilities and adds a contract to maintain. A backend-for-frontend would reduce browser token exposure and add deployment, session storage, CSRF safeguards and on-call cost. Providers should remain scoped to the host injector until remote-owned authentication is designed. A single facade reduces duplicated work within one tab, while independent tabs and deployments create separate state owners. Provider additions require contract, issuer, logout and tenancy verification before rollout.

## Interview preparation

### Foundational and advanced questions

1. **What does the strategy own?** It maps provider operations and protocol output into the app's lifecycle and user contracts. Components call the facade, which coordinates app-state transitions and session ownership.
2. **Why use an Angular injection token for the strategy?** TypeScript interfaces disappear at runtime. The token supplies a stable runtime identity while letting tests replace the implementation.
3. **What does the provider discriminant buy?** The `provider` field narrows config to its real inputs. OIDC needs authority and redirect details, while future LEGACY would need `apiBaseUrl`.
4. **Why an environment provider?** This binds identity infrastructure to an app or route injector. Component providers could introduce a second authority context or a second strategy instance accidentally.
5. **Why an optional callback capability?** Callback proof is meaningful for browser OIDC flow. The consumer requires an explicit `true`, so an absent method cannot authorize restoration.
6. **Why return `Promise<AuthState>` from initialization?** The provider may wait for SDK and network work. The typed result makes authenticated, unauthenticated and error outcomes explicit for orchestration.
7. **Why type refresh as `string | null`?** A current session may yield no usable credential. The caller must handle that branch without constructing a bearer header or replaying an API request.
8. **Why expose lifecycle events separately?** Renewal is long-lived and asynchronous. An observable lets future consumers observe sanitized state changes independently of a single login promise.
9. **What identity claims feed authorization?** The current Keycloak mapper separates realm roles from client-specific permission strings. Authorization later filters permission strings against the known registry.
10. **Where is the provider public surface?** The library `src/index.ts` barrel exposes the contract and supported entry points. Internal SDK details remain in the mapper and strategy.

### Principal Engineer scenarios

1. **Two remotes resolve separate strategy instances. How do you investigate?** Trace host and route injectors and federation share rules. Compare provider instances and auth event volume. Establish one host-owned contract before exposing independent remote auth.
2. **A second provider needs no browser callback. What changes?** Add its own discriminated config and adapter. Preserve token and logout behavior at the boundary. Exercise missing callback capability to confirm it cannot restore an OIDC return target.
3. **A release points the OIDC authority to the wrong environment. What is first response?** Check environment config and exact issuer/client/redirect tuple, then roll back the configuration. Observe sanitized config and failure categories, with no callback query or token payload.
4. **An SDK update changes refresh response shape. How do you handle release risk?** Add contract coverage against the installed SDK and validate null, error and successful refresh under concurrency. Keep the public facade stable and canary the adapter change.
5. **A partner wants multiple tenants in one shell process. What ownership model applies?** Key the strategy, store, generation and callback evidence to a tenant/session scope. A singleton carrying mutable tenant config risks cross-user or cross-tenant reuse.
6. **The business asks for production fallback to LEGACY during outage. What is the review?** Determine identity equivalence, permissions, tenant mapping, audit and support requirements. Today it intentionally fails startup. Treat fallback as a new design and migration project.
7. **API teams propose importing the SDK everywhere. What trade-off matters?** A shared facade centralizes expiration, ownership and secure request checks. Direct calls lower short-term friction and multiply locations that need coordinated fixes and SDK upgrades.
8. **A remote asks to read refresh tokens. What boundary meets its need?** Supply a host-owned authenticated HTTP abstraction or scoped service. Keep credential rotation and replay policy with the provider and shell owners.
9. **The app has sporadic double login because providers are duplicated. What evidence do you capture?** Count provider bootstrap and redirect initiations per tab using safe event identifiers. Test injector and import boundaries under host/remote startup orders.
10. **How do you compare a BFF migration to the current approach?** Compare credential exposure, session revocation, CSRF controls, latency, cost, failure modes and team ownership. Pilot with one route and measure auth success plus operational load.

### Follow-up and cross-questions

1. **Can a type assertion make unsupported config safe?** Runtime values can bypass compile-time checks. Provider dispatch and deployment validation remain necessary.
2. **Can the same abstraction promise logout everywhere?** The API can promise local invalidation behavior. IdP SSO logout completion and federation semantics vary and must be documented.
3. **What fails if events contain full state objects?** Broad listeners could capture personal data or credentials in logs. Emit named transitions with safe bounded metadata.
4. **Where would the strategy boundary sit after BFF adoption?** Behind the facade as a browser session adapter, while server-side provider integration owns the token exchange and renewal.
5. **How do you prove a remote used the intended strategy?** Use injector-aware integration coverage through router and remote mounting paths, then verify one host-owned session during a canary.
