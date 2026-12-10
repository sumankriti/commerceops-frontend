# 21. RBAC, permissions and AuthorizationService

**Status:** Implemented in the checkpoint working tree. CO-17 remains In Progress. The user reported 68 previously passing RBAC cases across four suites, and 27 authorization-service cases are visible in source. Use the [verification ledger](README.md#checkpoint-verification) for current execution. Permission-aware navigation monitoring is pending verification.

## Business requirement

CommerceOps roles should reflect organizational identity while a separate capability vocabulary governs specific dashboard, product, inventory and user operations. Access should update with the authenticated account and its current claims, and unrecognized capabilities should fail closed.

- Functional requirements include canonical roles and permissions, explicit permission membership, single/any/all queries, reactive consumers and empty policies that deny.
- Non-functional requirements include predictable claim provenance, fast lookups when the UI rerenders, strict typing, a stable shared vocabulary and clear separation from server resource enforcement.

## Architecture

HLD. Provider claims become a canonical authenticated user. The shell consumes permission predicates for its guarded routes and view decisions. A business API evaluates authoritative policies separately.

```mermaid
flowchart LR
  Keycloak --> OIDCStrategy --> AuthUser
  AuthUser --> AuthState --> AuthorizationService
  AuthorizationService --> ShellRoutes
  AuthorizationService --> AccessDeniedActions
  ShellRoutes --> API[Resource-level API authorization]
```

LLD. Computed sets derive from AuthFacade state and the permission allowlist. Sets deduplicate input and offer stable member checks between signal changes.

```mermaid
flowchart LR
  AuthFacade --> AuthenticatedGate
  AuthenticatedGate --> RealmRoles[Role set]
  AuthenticatedGate --> KnownPermissionFilter --> ClientPermissions[Permission set]
  RealmRoles --> HasRole
  ClientPermissions --> PermissionQueries[hasPermission / hasAnyPermission / hasAllPermissions]
```

```mermaid
sequenceDiagram
  participant K as Keycloak
  participant S as OIDC strategy
  participant F as Auth state and facade
  participant A as Authorization service
  participant R as Route policy
  K-->>S: Token claims after SDK validation
  S->>S: Validate and map relevant realm and client claims
  S->>F: Canonical authenticated user
  R->>A: Request product:view decision
  A->>F: Read current session and permissions
  A-->>R: Grant or deny
```

## Chronology and source

1. [6dc6ffd](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) established the canonical user, provider claim mapper and facade. The working tree adds the typed permission vocabulary and derived checks.
2. CO-17 tracks mapping, routes, UI controls, viewer/admin verification and backend enforcement. Individual original implementation commands and intermediate changes are historical evidence unavailable. [CO-17](https://kritisuman.atlassian.net/browse/CO-17).

| File                                                                        | Responsibility                                                                                        |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `shared/authentication/src/lib/mappers/keycloak-user.mapper.ts`             | Map realm access roles and only the configured client's roles into canonical permissions.             |
| `shared/authentication/src/lib/authorization/authorization.permissions.ts`  | Define the typed application vocabulary and runtime matcher.                                          |
| `shared/authentication/src/lib/authorization/authorization.service.ts`      | Build reactive sets for authenticated users and expose membership checks.                             |
| `shared/authentication/src/lib/authorization/authorization.service.spec.ts` | Test case sensitivity, invalid and duplicate claims, empty policy, revocation and reactive consumers. |
| `commerceops-shell/src/app/app.routes.ts`                                   | Require `dashboard:view` and `product:view` on active protected route definitions.                    |

Repository excerpt from the Keycloak mapper.

```typescript
permissions: [...new Set(claims.resource_access?.[clientId]?.roles ?? [])];
```

The current catalog defines dashboard view, product view/create/update/delete, inventory view/update and user management. Declaring a permission in the catalog does not by itself implement a UI or an API. AuthorizationService filters known permissions on read and does not automatically grant them to any textual administrative role. Realm roles are compared case-sensitively.

## Failures, fixes and verification

Tests reproduce invalid and missing claim cases, role/permission confusion, duplicate grants and sign-out leakage. In those cases the mechanism is a mismatch between a caller's requested permission and the current known client capability set. Filtering and authenticated-session gating enforce a default deny. A tracked production privilege incident and its original fix commands are historical evidence unavailable. The 68-case checkpoint claim is user-reported, and Jira CO-17 has no historical comment storing that number. The [verification ledger](README.md#checkpoint-verification) records exact fresh commands and outcomes.

## Alternatives, operational considerations and limits

A role-only UI is cheap to start and costly to evolve as responsibilities split. Permission checks use a stable capability vocabulary, require mapping coordination with the IdP and still need object- and tenant-level API checks. An external policy engine can improve operational control and attribute-rich decisions at scale but introduces a network dependency, decision caching and policy version rollout costs. Local computed sets make common checks inexpensive and testable. Their visibility of revocation depends on updated session claims unless the server uses another authoritative mechanism. Production process for assigning actor roles, monitoring drift, live viewer/admin verification and permission-aware navigation monitoring belongs to remaining CO-17 work.

## Interview preparation

### Foundational and advanced questions

1. **What are roles and permissions in CommerceOps?** Roles describe realm-level membership. Permissions are mapped from the configured client and name specific application capabilities.

2. **Where does a permission become recognized?** The mapper associates the configured client's claims with canonical permissions, and isKnownPermission filters allowed application strings before set membership can grant access.

3. **Why derive Permission from PERMISSIONS?** Literal types keep call sites in step with the catalog at compile time. Runtime checking remains important because external claims and route metadata enter through untyped boundaries.

4. **What does empty hasAllPermissions return?** It returns false by explicit length check. A vacuously true JavaScript every call would silently allow an incomplete policy.

5. **Why are local permission sets computed?** Angular caches the derivation until a dependency changes. Repeated view or guard checks then use membership lookups without scanning all raw claims each time.

6. **Why are role checks case-sensitive?** Role identifiers belong to a governed IdP namespace. Coercion could merge two authorities that happen to differ in case.

7. **Why deduplicate realm roles and client permissions?** Duplicate identity data has no effect on grant semantics, and set-based membership avoids extra work and nondeterministic rendering tied to duplicate entries.

8. **Who owns the resource decision for product edits?** The API serving the edit validates identity, tenant, object and requested action. Browser permission checks only shape access and affordances in the shell.

9. **Can an administrative realm role imply all product permissions?** The implemented service grants only explicit permissions, and a dedicated test covers the ADMIN case. Broader grants would need a deliberate IdP policy and review.

10. **What should happen on logout?** Facade authentication changes invalidate derived sets, so old claims no longer grant any local action, even if another asynchronous operation still holds the previous user's data.

### Principal Engineer scenarios

1. **The IdP emits a Products role into the wrong audience. How do you triage?** Compare the configured client ID and the client-specific claim namespace with synthetic test identities. Correct the mapping for the CommerceOps client.

2. **Two teams want to share the same product update grant. What contract do you negotiate?** Agree on ownership, semantics, rollout, effect on existing accounts and backend counterpart. If they authorize different resources or actions, define separate scopes and test collisions.

3. **A viewer becomes an admin while using the shell. What timing do you promise?** Specify availability after successful updated-claim acquisition or authoritative backend decision. Token renewal, UI recomputation and route transitions are separate events and need separate instrumentation.

4. **The API returns 403 even though the link was visible. How do you investigate?** Compare role and permission mapping, browser token freshness, API audience and object policy without collecting raw authentication data. Keep deny behavior and expose a safe support correlation.

5. **How would you model tenant-specific products?** Keep product:view as a coarse capability and ask the API to enforce tenant and object membership. Consider explicit ABAC rules when role combinations would explode.

6. **What do you do when an entitlement has compliance significance?** Attach evidence at the authoritative enforcement point and log permission-decision class, policy version and redacted actor correlation. Client click telemetry serves a different purpose.

7. **A token is large because there are thousands of grants. How would you redesign?** Keep coarse claims and move fine-grained grants to centralized decisions or a bounded server-managed entitlement view. Budget cache invalidation, latency and maximum header size.

8. **A grant is renamed during a phased rollout. How do you maintain availability?** Coordinate a bounded compatibility window in IdP and consumer versions with documented deprecation. Verify compatibility preserves the narrower intended meaning and later remove the alias.

9. **Frontend developers want convenient wildcard permissions. What is your decision?** Define one explicit interpretation, owner and audit process before adding wildcard behavior. Unknown values currently deny and that behavior keeps partial rollout mistakes safe.

10. **A requirement demands immediate revocation of active access. What changes?** Enforce immediate backend policy through an authoritative online check or controlled freshness. Combine a verified active-route monitor with data eviction and a documented browser convergence target.

### Follow-up and cross-questions

1. **What if a role exists but the user's account is unauthenticated?** The derived role set is empty until AuthFacade indicates an authenticated session. The API should make an equivalent independent authentication decision.

2. **Could you use array membership instead of sets?** Yes for a tiny stable catalog. Sets fit repeated checks and deduplicated inputs, at the cost of creating new sets when signals change.

3. **Can presence of a known permission be trusted if it comes from local storage?** The code relies on auth and validated provider claims to construct the canonical user. Browser state is never an authoritative proof for API enforcement.

4. **Can the route data describe any/all semantics today?** Current route metadata carries a single requiredPermission, while AuthorizationService offers composition helpers. Adding richer route types needs a deliberate schema and tests.

5. **Would backend and UI have identical denial behavior?** UIs can show a safe recovery path. APIs can deliberately omit resource existence details while returning the appropriate standardized decision for the request.
