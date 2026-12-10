# authentication

This library was generated with [Nx](https://nx.dev).

## Running unit tests

Run `nx test authentication` to execute the unit tests.

## Step 10.2.21.4.12 — Callback evidence

The shell can restore a transaction-bound destination after an authorization-code callback only when it has evidence that the callback established the current session. A regular reload can restore a cached session and preserve the current route.

The parser accepts the authorization-code response in the query at the configured redirect endpoint. It rejects ambiguous parameter encodings, duplicate response fields, fragments, and token-bearing responses. Passive session checks give the SDK a URL without callback parameters and preserve the browser route.

The OIDC strategy compares the callback state with the SDK's registered state before calling `checkAuth` with the captured callback URL. In `angular-auth-oidc-client` 22.0.3, the callback branch exchanges the code with PKCE, publishes `NewAuthenticationResult` after validation, and emits `stsCallback$` before the check returns. The strategy requires that order, a successful non-renewal validation event for the returned configuration, the callback state recorded by the SDK during the exchange, and valid application claims. The exchange state check reads SDK storage without adding a network request. SDK logs are disabled because they can include callback URLs, token responses, and raw errors.

Evidence is held in memory for the strategy session generation. Logout cancels in-flight checks, and generation changes invalidate evidence. The facade checks its own generation before accepting evidence, and the coordinator requires that evidence before consuming the return URL. Callback outcomes without evidence go to the existing authentication error page.

The SDK owns code exchange, PKCE, nonce, and token validation. The public events are shared across SDK configurations, so the strategy correlates them using the active single-flight check, the returned configuration, and the recorded exchange state. The tests exercise the installed SDK with local fixtures and Angular's HTTP testing backend. A deployed identity provider and browser redirect are outside this verification.

### Principal Engineer interview questions

- How would you prove a browser callback established a new session when the SDK also supports cached sessions?
- How should logout and session replacement interact with in-flight authentication, and how would you test those races?
- Which SDK behaviors should an integration test pin before upgrading the dependency?

## Step 10.2.22 — Protected shell and microfrontend routes

The login and authentication error routes are public. The shell applies `CanActivateChild` to dashboard and products. Protected children rerun activation checks on query and fragment changes. Products also uses `CanMatch` during route recognition, before Angular can reach its lazy loader. Both guards reuse the same authentication decision and root facade.

The guards wait up to 15 seconds for an initializing session. Missing and expired sessions go to login with an allowlisted return URL. The match guard serializes the active router target, including its query and fragment. Errors or timeouts go to the public authentication error route. Login and logout in progress cancel protected navigation. After the activation check allows navigation, it watches the session until the router finishes that navigation and aborts it if the session changes. Login validates the return destination again before saving it, and the callback coordinator still requires transaction-bound evidence for the current session before restoring it.

The products loader checks authentication immediately before invoking Native Federation and checks session ownership again when loading settles. A remote failure during an authenticated navigation still renders the remote-unavailable page. The shell has no router preloading for the products route. Native Federation still reads remote metadata during bootstrap, and the browser may finish imports started while authenticated. Route guards control shell navigation. Backend APIs must validate the caller's token and permissions independently.

### Principal Engineer interview questions

- Where do `CanMatch` and `CanActivateChild` run, and how does preloading change the behavior of a guarded remote?
- How can a shell retain a full deep link without introducing an open redirect or letting an obsolete session restore it?
- What happens when logout intersects route recognition, component loading, and backend requests?
