# 19. Deep linking and secure return URL management

**Status:** Implemented. The historical CO-14 and CO-15 automated milestones and CO-16 browser checklist were recorded in Jira on 2026-12-10. The checkpoint run is recorded in the [verification ledger](README.md#checkpoint-verification).

## Business requirement

An operator opening an authorized dashboard or product bookmark must reach that destination after login, retaining usable query and fragment state. Expired, altered, unknown, or unowned destinations must lead to a safe location without leaking authentication data or causing a redirect loop.

- Functional requirements include guard capture, an explicit internal route allowlist, one pending destination per tab, transaction binding, one-use restoration, and a dashboard fallback for a validated callback without a restorable destination.
- Non-functional requirements include bounded input size and lifetime, defensive storage reads, fail-closed ownership checks, no raw callback values in diagnostics, and reauthorization on the restored route.

## Architecture

HLD. The shell owns navigation and the authentication library owns validation and transaction storage. The identity provider authenticates the user, and the shell restores the destination through its normal router.

```mermaid
flowchart LR
  Operator --> ShellRouter --> Login
  Login --> AuthLibrary --> IdP
  IdP --> CallbackCoordinator --> ShellRouter
```

LLD. The validator applies an explicit route policy on save and again when reading. The callback coordinator must also prove the SDK accepted the callback for the captured session generation.

```mermaid
flowchart LR
  Guard --> Validator
  Login --> Store[ReturnUrlStorageService]
  Store --> Validator
  Store --> SessionStorage
  Strategy -->|bind state before redirect| Store
  Coordinator --> Facade
  Coordinator -->|consume matching state| Store
  Coordinator --> Router
```

```mermaid
sequenceDiagram
  participant O as Operator
  participant G as Route guard
  participant L as Login and OIDC strategy
  participant S as Return URL storage
  participant I as Identity provider
  participant C as Callback coordinator
  O->>G: Open protected product link
  G-->>O: Route to login with validated returnUrl
  O->>L: Start sign-in
  L->>S: Save destination and bind registered transaction
  L->>I: Redirect for authentication
  I-->>C: Redirect to configured callback
  C->>S: Consume using validated transaction
  C-->>O: Authorized destination or dashboard
```

## Chronology and source

1. Commit [6dc6ffd](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) established the auth facade, store and OIDC provider baseline. The local checkpoint adds the restore policy and shell integration. Historical evidence unavailable for the original edit commands and ordering of individual working-tree changes.
2. The CO-14 acceptance comment records the validated callback and matching destination rule. CO-15 records protected route and deep-link integration. CO-16 records manual real-provider deep-link restoration as reported by the user. [CO-14 evidence](https://kritisuman.atlassian.net/browse/CO-14?focusedCommentId=10000), [CO-15 evidence](https://kritisuman.atlassian.net/browse/CO-15?focusedCommentId=10001), [CO-16 evidence](https://kritisuman.atlassian.net/browse/CO-16?focusedCommentId=10002).

| File                                                                                             | Responsibility                                                                                    |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `shared/authentication/src/lib/utils/return-url.validator.ts`                                    | Restrict root-relative URL syntax and enforce path boundary and allowlist.                        |
| `shared/authentication/src/lib/services/return-url-storage.service.ts`                           | Validate timestamp and storage record, bind ownership and remove before returning a value.        |
| `shared/authentication/src/lib/guards/auth.guard.ts`                                             | Use a validated target in the login redirect.                                                     |
| `commerceops-shell/src/app/pages/login/login.ts`                                                 | Handle the login route and pass the validated destination into the login flow.                    |
| `commerceops-shell/src/app/core/auth/auth-navigation-coordinator/auth-navigation-coordinator.ts` | Coordinate SDK callback acceptance, one-use restore and session checks around initial navigation. |
| `commerceops-shell/src/app/app.config.ts`                                                        | Configure `/dashboard` and `/products` and a ten-minute return URL TTL.                           |

Repository excerpt from the coordinator.

```typescript
const destination =
  this.returnUrlStorage.consumeForTransaction(callback.transactionState) ??
  '/dashboard';
```

The validator limits the input to 2,048 characters, rejects ambiguous path forms and matches each allowed root exactly or at a slash boundary. A URL parser checks origin. The record stores a URL, a creation timestamp and an optional transaction identifier in tab-scoped storage. Storage errors and malformed, expired or future-dated records produce a safe fallback.

## Failures, fixes and verification

CO-14 documents acceptance after regressions addressed cached-session false positive callback acceptance and stale generations. A status of authenticated alone could incorrectly authorize the return URL step. The coordinator now requires a validated callback tied to the current generation before consuming the matching record. CO-15 reported 890 tests passing and one Chromium test with a test provider. CO-16 recorded successful deep-link restoration in a user-reported live checklist. Original supporting commands and uncensored browser diagnostics are historical evidence unavailable.

The source coverage is in `return-url.validator.spec.ts`, `return-url-storage.service.spec.ts`, `auth-navigation-coordinator.spec.ts` and `app.routes.spec.ts`. The exact commands and fresh outcomes are in the [verification ledger](README.md#checkpoint-verification).

## Alternatives, operational considerations and limits

A full destination in OIDC state simplifies recovery across tabs but expands the value that crosses the identity boundary and demands parsing and signing discipline. A server-backed opaque pointer offers lifecycle control and cross-tab recovery while adding a service, retention obligations and latency. Tab-local storage keeps the cost and lookup latency low. It deliberately accepts losing the bookmark on blocked storage, a new tab, expiry or conflicting sign-in. The allowlist is simple to audit and must evolve with routes. The guard still decides whether the user may see the destination. Since the real provider test is historical, the fresh checkpoint does not establish current cross-browser storage behavior.

## Interview preparation

### Foundational and advanced questions

1. **What is a protected deep link?** It identifies both a page and context within the page, such as a product list and an approved filter. The access policy remains on the target even when a login temporarily interrupts navigation.

2. **Why save an internal URL instead of a fully qualified URL?** A single-root path narrows redirect authority to the application. CommerceOps uses a parser with a fixed validation origin to check this property and accepts only allowed path roots.

3. **Why check boundaries after normalization?** A naive prefix comparison could group unrelated route names with the intended route. CommerceOps checks equality or a slash boundary after validating the raw path so ambiguous input cannot redefine the path.

4. **Why preserve query and fragment?** They can contain product filter and selection state the operator needs. Paths receive stricter structural matching, while each destination remains responsible for interpreting its own parameters.

5. **What does bindTransaction do?** It associates a saved bookmark with the transaction created by the current login. If another transaction already owns that record, the service preserves that ownership.

6. **Why delete before returning?** If deletion fails, continuing would let the same record survive for reuse. Removal first gives one-consumption behavior on the tab-local synchronous storage boundary.

7. **How does TTL help?** A bounded lifetime limits obsolete bookmark restoration and stale data in storage. CommerceOps also rejects future timestamps because subtraction alone could otherwise extend record lifetime.

8. **Is browser storage a source of authorization?** It supplies an untrusted candidate destination. The service validates it again and Angular route guards enforce the current user's access, so changing storage cannot grant access.

9. **How do you distinguish a refresh from a callback?** The coordinator captures the URL before SDK cleanup and parses it against the configured callback. A non-callback leaves the current route intact after ordinary initialization.

10. **What is replaceUrl for?** It replaces the current history entry during restore, which reduces the chance of navigating back into a transient callback entry. Tests should exercise browser history if that behavior is a release requirement.

### Principal Engineer scenarios

1. **Two login clicks race. How do you decide which bookmark wins?** Define a single owner before redirect and bind only after state registration. Preserve existing ownership on mismatches and instrument whether any attempted rewrite is safely discarded.

2. **A customer sees dashboard after login instead of their bookmark. How do you triage?** Separate destination validation, storage write, TTL, transaction binding, callback acceptance and route permission. Record stage outcomes under a local correlation ID that contains no URL or callback material.

3. **Browser storage throws in hardened mode. What should survive?** Login itself can proceed where its provider constraints permit it. Return URL storage yields failure or an empty result and the validated callback sends the user to dashboard without replaying the stored record.

4. **A route moves between teams. How would you migrate bookmarks?** Coordinate a route alias and allowlist policy with the shell owner, retain permission checks on both routes, and use approved internal redirects until bookmarks age out.

5. **Users open three tabs and authenticate separately. What are the trade-offs?** Tab-local storage isolates ordinary attempts. A server-side pointer may satisfy seamless multi-tab recovery if the business justifies complexity, cross-tab binding semantics and cleanup costs.

6. **The account loses product access during login. What outcome is correct?** The restore flow may still present the validated product URL to the router. The route-level permission check denies entry and should avoid initiating remote page loading.

7. **Support requests exact URLs in auth telemetry. What do you propose?** Log a small allowlisted route category and stage result while excluding parameters and fragments. Give support a short synthetic incident key to connect reports without collecting customer context.

8. **Callback completion arrives after a second login. What prevents bad navigation?** The validated callback evidence, storage owner and captured session generation all have to agree. Check generation again immediately before post-bootstrap navigation to discard the older operation.

9. **Product asks for a bookmark under an unlisted settings subtree. What is the review?** Define the subtree's security boundary, route owners and loop risk before extending the allowlist. Add positive and negative boundary cases and prove separate permission enforcement.

10. **An operator's clock jumps during IdP interaction. What failure is acceptable?** A valid login can fall back to dashboard when the record age becomes unacceptable. Provide an observable fallback reason without private values and test both future-date rejection and expiry boundaries.

### Follow-up and cross-questions

1. **Do PKCE and return URL matching solve the same problem?** PKCE binds the code exchange to its verifier. The application uses transaction ownership to determine whether a stored navigation destination belongs to an accepted login.

2. **Would a server-side signed return URL remove the allowlist need?** Signing demonstrates provenance and integrity. The server and client still need a destination policy so issuing services cannot authorize unsafe redirect targets inadvertently.

3. **Why test raw and parsed forms?** Different grammar layers can reinterpret the same input. Raw validation constrains encoding syntax, while the parsed result establishes effective origin and pathname.

4. **Can the saved product URL include sensitive information?** A route may receive inappropriate user data even when its path is allowed. Treat route parameters under a data-classification policy and keep them out of logs.

5. **How would you prove a fallback is safe for a user with no permissions?** Keep dashboard protected and exercise the whole public-login to dashboard to Access Denied transition. Assert the terminal URL and absence of the Products loader call.
