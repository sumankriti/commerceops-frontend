# 22. Permission guards and Access Denied page

**Status:** Implemented in the checkpoint working tree under CO-17, with 19 permission guard cases and 11 Access Denied cases enumerated in source. The user previously confirmed a 68-case RBAC baseline across four suites. Current outcomes are in the [verification ledger](README.md#checkpoint-verification). Active-route permission monitoring is pending verification.

## Business requirement

An authenticated operator with insufficient permission should receive understandable recovery options without entering the protected page or getting trapped in a redirect. Guests and users with authentication problems need the existing sign-in and auth-error workflows.

- Functional requirements include auth-first evaluation, passing through auth redirects and cancellation, denial for absent or unrecognized permission, permission-filtered recovery links and a sign-out action.
- Non-functional requirements include accessible feedback, lifecycle cleanup for guard and sign-out state, a safe failure message, and no exposure of entitlement details in public routes.

## Architecture

HLD. Shell routing delegates identity and permission decisions to the authentication library. A denied, authenticated user receives a shell-local recovery page under the authenticated layout.

```mermaid
flowchart LR
  Operator --> ShellRouter --> AuthGuard
  AuthGuard -->|successful auth| PermissionGuard
  AuthGuard -->|login or error| PublicPages
  PermissionGuard -->|allow| ProtectedPage
  PermissionGuard -->|deny| AccessDenied --> CheckedRecoveryLinks
```

LLD. The guard factory binds one capability to a route. If authentication succeeds, authorization evaluates membership. The component derives link visibility from the same service and keeps its sign-out action single-flight at the UI boundary.

```mermaid
flowchart LR
  PermissionFactory --> EvaluatePermission
  AuthDecision --> EvaluatePermission
  EvaluatePermission --> AuthorizationService
  AuthorizationService --> AccessDeniedComputedLinks
  AccessDeniedSignOut --> AuthFacade
  AccessDeniedSignOut --> Router
```

```mermaid
sequenceDiagram
  participant R as Router
  participant G as Permission guard
  participant A as Auth and authorization
  participant D as Access Denied
  R->>G: Visit protected route
  G->>A: Evaluate authentication first
  alt Authenticated without required permission
    G-->>R: Return Access Denied UrlTree
    R->>D: Render inside authenticated layout
    D->>A: Read permissions for recovery links
  else Auth redirect or cancellation
    G-->>R: Preserve authentication verdict
  end
```

## Chronology and source

1. The auth baseline in [6dc6ffd](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) preceded the protected shell milestone [CO-15](https://kritisuman.atlassian.net/browse/CO-15).
2. The CO-17 working tree adds typed match and activation guards, the denial route and the page component. Git has no independent commits for these local edits at this point. Historical evidence unavailable for exact edit commands and intermediate revisions. [CO-17](https://kritisuman.atlassian.net/browse/CO-17).

| File                                                                  | Responsibility                                                                                    |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `shared/authentication/src/lib/guards/permission.guard.ts`            | Evaluate after auth, return a denial UrlTree and watch a still-current activation.                |
| `shared/authentication/src/lib/guards/permission.guard.spec.ts`       | Cover preserved auth decisions, incorrect configuration, waiting and revoked permissions.         |
| `commerceops-shell/src/app/app.routes.ts`                             | Bind dashboard and product permissions, expose denial under the authenticated layout.             |
| `commerceops-shell/src/app/pages/access-denied/access-denied.ts`      | Calculate available actions and control sign-out state and navigation.                            |
| `commerceops-shell/src/app/pages/access-denied/access-denied.html`    | Display general denial, conditional recovery links, accessible error alert and sign-out button.   |
| `commerceops-shell/src/app/pages/access-denied/access-denied.spec.ts` | Test visible controls, reactive permissions and exact behavior on failure and duplicate sign-out. |

Repository excerpt from permission evaluation.

```typescript
if (decision !== true) {
  return decision;
}
```

The guard uses `router.createUrlTree(['/access-denied'])` for authenticated denials. The page references the heading with `aria-labelledby`, hides its decorative icon from assistive technology, and uses `role="alert"` for failed sign-out. The route has no business permission requirement of its own.

## Failures, fixes and verification

The source tests cover a missing entitlement, denies at both phases, unknown permission configuration, and a logout promise that fails or leaves the account authenticated. Those conditions must retain their original cause. A denial route without an entitlement prevents a user with zero grants from looping, and the page only navigates to login after logout leaves the session unauthenticated. No independently observed production denial incident or original fix command is documented. Historical evidence unavailable. See the [verification ledger](README.md#checkpoint-verification) for exact execution results.

## Alternatives, operational considerations and limits

An inline disabled state may work for a single visible action, while a dedicated 403-style page gives a consistent deep-link recovery surface. An imperative redirect in a guard requires more cancellation coordination than returning UrlTree. A public denial route makes recovery easier but disconnects it from the authenticated session and risks ambiguity. CommerceOps' authenticated page avoids publishing resource identity details and offers only permitted links. It changes the browser UI without setting a 403 status on the initial HTML document. Server responses still require authoritative checks. Keyboard focus restoration and permission updates for already-visible protected routes need explicit verification before broader rollout.

## Interview preparation

### Foundational and advanced questions

1. **Why check auth before permission?** Authentication outcomes determine whether to sign in, cancel or show an auth error. An empty permissions set during initialization would otherwise render an incorrect Access Denied page.

2. **How should an authenticated missing grant appear?** The guard returns a UrlTree for the authenticated denial page. The UI explains the general issue and shows applicable links without exposing resource or grant internals.

3. **What happens to an unknown configured permission?** The guard fails closed after a runtime check. A typed literal avoids ordinary mistakes at compile time, but runtime validation covers external or cast data.

4. **Why is Access Denied allowed for a user with no grants?** It uses the authenticated layout but has no business permission required. Adding a grant would leave the people it serves without a terminal route.

5. **How do recovery links stay current?** The page computes their visibility from AuthorizationService. A change to permissions invalidates the computation and Angular updates the relevant conditional anchors.

6. **What does a 403 heading mean in this SPA?** It describes the permission condition to the operator. A client-side Angular navigation does not change the response status of the already-served HTML.

7. **How is sign-out duplication prevented?** The component sets signingOut before awaiting AuthFacade.logout, disables the control and refuses a second handler entry. The facade handles its own operation boundary.

8. **Why keep a safe error when logout fails?** The session may remain authenticated and a promise may reject. A generic observable error gives users recovery without exposing provider data or displaying a login route over a surviving session.

9. **Why use a link for recovery navigation?** An anchor with RouterLink preserves expected semantics and keyboard accessibility. The button represents an action with asynchronous side effects.

10. **How can a unit test sense unauthorized disclosure?** Assert that permitted recovery options are present only with corresponding grants and that general denial does not list internal roles or permission names.

### Principal Engineer scenarios

1. **A denied user with no grants is trapped by the default route. What do you verify?** Trace protected default redirect and final route selection with actual Angular Router. The denial page should be authenticated, entitlement-free and a terminal route for that state.

2. **Support requests showing which permission is missing. How do you decide?** Determine whether capability names or resource existence disclose operational details. Offer a generic support identifier and expose more detail only in appropriately scoped support systems.

3. **A page uses a custom permission guard pattern. How do you migrate?** Inventory verdicts, ensure auth redirects pass through, move typed policy to the shared factory and add router-level parity tests. Roll out in a low-risk route first.

4. **Navigation to Access Denied succeeds but focus stays in vanished content. How do you fix readiness?** Add a keyboard and screen-reader check with focused heading or region behavior coordinated by the shell. Include real browser assertions and a visible focus policy.

5. **Both shell and remote need an insufficient entitlement experience. What belongs where?** The host owns cross-route denial and session recovery. The remote owns domain-specific inline denial for operations, with the API making the actual resource decision.

6. **A logout provider timeout is frequent. How do you stabilize?** Observe local session clearing and remote termination independently, keep safe recovery in the page and use a bounded policy for provider failures. Test browser back behavior and repeat attempts.

7. **An account is logged out from a second tab while viewing Access Denied. What guarantee do you negotiate?** Document the browser synchronization model and required convergence. API enforcement remains authoritative, while shell session signals, storage or broadcast events can drive UI transition if designed.

8. **How do rollout teams verify permissions without collecting new credentials?** Use preconfigured, isolated test principals and inspect sanitized outcome classes. Capture role-independent coverage in fixture tests plus a cross-browser integration subset.

9. **You add shell links beside the Products route. Is hiding them sufficient?** Hide inaccessible affordances and also require explicitly guarded routes. Verify direct URLs and API requests remain denied where appropriate.

10. **How would you prioritize UX if gateway policies become stricter than UI rules?** Preserve server denials and provide actionable, generic error handling. Update the claim contract or UI policy after confirming the discrepancy against authoritative rules.

### Follow-up and cross-questions

1. **What do you assert if AuthGuard returns false?** Permission evaluation must preserve false and avoid invoking AuthorizationService. Otherwise canceled login and logout states could be turned into unauthorized redirects.

2. **When does Access Denied reauthorization occur?** Its recovery links update reactively, and a subsequent click goes through normal route authorization. The draft active-route monitor is separate and awaits verification.

3. **Can route guard logic rely on static route metadata alone?** It can use metadata as configuration, but effective access still depends on current auth state and known permission checks. Keep metadata and guard arguments aligned with tests.

4. **Why test duplicate sign-out at both UI and facade boundaries?** The component test checks keyboard and click behavior plus local status. The facade test covers multiple callers from separate views, interceptors or lifecycle code.

5. **What should you remove from guard-level logging?** Avoid raw paths with query or fragments, identity claims and authentication provider errors. Use bounded decision classes for debugging without exposing session data.
