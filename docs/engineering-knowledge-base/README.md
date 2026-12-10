# CommerceOps — Principal Engineer Engineering Knowledge Base

This knowledge base documents the CommerceOps frontend from its Nx inception through the authentication and RBAC checkpoint. It separates repository source, results reproduced for this checkpoint, Jira-reported historical evidence, and proposed architecture. Historical evidence unavailable means the original command, result, or other record could not be recovered from those sources.

The workspace was paused at Step 10.2.24.8.2, permission-aware navigation monitoring. Route entry authorization and in-flight navigation have existing regression coverage. Re-evaluation after an authorized route is already active is a draft in the working tree and remains pending. The checkpoint excludes its root wiring and the local diagnostic route.

The 27 topics were published and read back in the CommerceOps Confluence space. The interview index links to all 675 questions and answers. [Engineering Knowledge Base](https://kritisuman.atlassian.net/wiki/spaces/CO/pages/557057) · [Interview Preparation Index](https://kritisuman.atlassian.net/wiki/spaces/CO/pages/163878)

## Checkpoint verification

The audit began on local `main`, matching commit [6dc6ffd](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffda682d202a7ae75ac2b7b1099229c7bc2f) and one commit ahead of the local `origin/main` tracking ref at [0b4469a](https://github.com/sumankriti/commerceops-frontend/commit/0b4469aeaf2e946e83519ae3232cf950d90af0d1). The proposed changes were staged on `feature/commerceops-auth-rbac-checkpoint`. The history hashes identify the baseline and are not approval or publication records.

The serial Jest run on the staged code snapshot used Node 24.22.3 and npm 11.19.1. Nx cache was bypassed.

| Target               | Suites passed | Tests passed | Failed |
| -------------------- | ------------: | -----------: | -----: |
| authentication       |            25 |          717 |      0 |
| http-infrastructure  |             6 |           98 |      0 |
| commerceops-shell    |            14 |          142 |      0 |
| commerceops-products |             2 |            2 |      0 |
| observability        |             2 |            5 |      0 |
| **Total**            |        **49** |      **964** |  **0** |

- The initial working-tree run had 953 passes and 12 failures across 965 tests. Ten permission activation tests lacked the `AuthFacade` dependency injected by the guard. Providing the narrow facade double restored the original assertions. The remaining two working-tree failures are root-app tests whose facade double lacks the authentication signal read by the draft monitor. The staged root excludes this monitor. The staged shell count also excludes the one browser-router unit case specific to the omitted diagnostic route.
- Authentication emitted one ts-jest TS151001 advisory in the serial run. Node emitted one `NO_COLOR` and `FORCE_COLOR` advisory per five Jest processes. A parallel snapshot run ended the authentication task without a Jest summary. The isolated rerun and the full serial run both passed all 717 authentication tests.
- Strict lint passed all seven projects with zero ESLint errors and zero ESLint warnings. Initial lint found three warnings under `--max-warnings=0`. The checkpoint typed the match-guard signature, removed a non-null assertion through a null fallback that still fails on absent data, and inferred the HTTP matcher type. Node emitted color environment advisories on the successful lint run.
- The normal build first failed Nx's project reference check. `nx sync` updated the references, and `nx sync:check` passed on the staged snapshot. The library build diagnostics reported TS5011 in authentication and HTTP infrastructure and TS5051 in HTTP infrastructure. Explicit root directories and separate TypeScript output directories address the source-root and output overlap. Removing HTTP infrastructure's source-inlining option addresses TS5051.
- All five staged production build targets succeeded outside the sandbox. Authentication, HTTP infrastructure, and observability compiled to TypeScript outputs. The shell and Products produced initial bundles of 149.28 kB and 147.39 kB respectively. Each Angular build warned that the generated welcome component's 7.03 kB stylesheet exceeds the 4.00 kB warning threshold. Federation produced two Products warnings about shared mappings and Angular secondary entry points, and one shell warning about secondary entry points. A sandboxed Products build reported an esbuild deadlock which was absent on the outside-sandbox retry.
- Playwright passed **6 of 6** browser cases on the staged code, with one shell and one standalone Products case each in Chromium, Firefox, and WebKit. The snapshot changed only the local ports and corresponding expected URLs in seven temporary files. The repository's local ports 4200 and 4201 were occupied. The checkpoint run used 24200 and 24201 and let Playwright manage server readiness. The first isolated run passed five cases. WebKit rejected the intercepted HTTP 302. The test provider now serves an HTML navigation to the callback, preserving the code exchange, PKCE and authorized dashboard-to-Products assertions. Browser tests use a test provider and an actual Products remote.
- `git diff --check` and `git diff --cached --check` passed after removing an incidental trailing-whitespace line without modifying the draft monitor's behavior.

### Commands executed

The two Nx variables avoid the sandbox's restricted Unix-socket workers. The production build runs with these same settings outside the sandbox.

```sh
NX_DAEMON=false NX_ISOLATE_PLUGINS=false npm exec -- nx show projects --json
NX_DAEMON=false NX_ISOLATE_PLUGINS=false npm exec -- nx sync
NX_DAEMON=false NX_ISOLATE_PLUGINS=false npm exec -- nx sync:check
NX_DAEMON=false NX_ISOLATE_PLUGINS=false npm exec -- nx run-many -t test --skipNxCache --outputStyle=static --parallel=1 -- --runInBand
NX_DAEMON=false NX_ISOLATE_PLUGINS=false npm exec -- nx run-many -t lint --skipNxCache --outputStyle=static --parallel=2 -- --max-warnings=0
NX_DAEMON=false NX_ISOLATE_PLUGINS=false npm exec -- nx run-many -t build --configuration=production --skipNxCache --outputStyle=static --parallel=1
NX_DAEMON=false NX_ISOLATE_PLUGINS=false WATCHPACK_POLLING=true npm exec -- nx run-many -t e2e --excludeTaskDependencies --skipNxCache --outputStyle=stream --parallel=1 -- --reporter=line
git diff --check
git diff --cached --check
```

## Jira checkpoint

| Issue                                                  | Verified Jira status | Evidence and remaining work                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------ | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [CO-3](https://kritisuman.atlassian.net/browse/CO-3)   | In Progress          | The frontend authentication and authorization effort remains open.                                                                                                                                                                                                                                    |
| [CO-14](https://kritisuman.atlassian.net/browse/CO-14) | Done                 | Jira records 864 historical passes, including callback regression and installed-SDK integration coverage. [Verification comment](https://kritisuman.atlassian.net/browse/CO-14?focusedCommentId=10000)                                                                                                |
| [CO-15](https://kritisuman.atlassian.net/browse/CO-15) | Done                 | Jira records 890 historical automated passes and 1 of 1 Chromium smoke test. [Verification comment](https://kritisuman.atlassian.net/browse/CO-15?focusedCommentId=10001)                                                                                                                             |
| [CO-16](https://kritisuman.atlassian.net/browse/CO-16) | Done                 | Jira records 12 manually verified real Keycloak scenarios and the 890-test historical baseline. This checkpoint did not repeat the live-provider exercise. [Verification comment](https://kritisuman.atlassian.net/browse/CO-16?focusedCommentId=10002)                                               |
| [CO-17](https://kritisuman.atlassian.net/browse/CO-17) | In Progress          | The user's 68 previously confirmed RBAC cases correspond to 27 authorization-service cases, 20 permission-guard cases, 11 Access Denied cases and 10 RBAC router cases. The existing cases run within the suites above. Active-route permission monitoring and live claim propagation remain pending. |
| [CO-18](https://kritisuman.atlassian.net/browse/CO-18) | To Do                | Authentication for independently running microfrontends remains pending.                                                                                                                                                                                                                              |
| [CO-19](https://kritisuman.atlassian.net/browse/CO-19) | To Do                | Final platform regression and documentation publication remain pending.                                                                                                                                                                                                                               |

## Repository audit

The original working tree contained 26 modified tracked files and 102 untracked files. The tracked diff contained 4,041 insertions and 268 deletions. The initial index was empty. The classification counts below treat each path once and describe mixed files in the checkpoint selection.

| Classification                            | Paths | Scope and checkpoint selection                                                                                                                                                                                                                          |
| ----------------------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production application code               |    65 | Shell bootstrap, auth, navigation and feedback, plus authentication contracts, OIDC callback and renewal handling, return URLs, guards, authorization service, and HTTP error infrastructure. Includes the HTTP project's exported generated component. |
| Unit and integration tests                |    35 | Jest library and shell tests and the Playwright shell smoke case. The staged router spec omits the one case for the local diagnostic route.                                                                                                             |
| Development configuration                 |     9 | Shell and root TypeScript configuration and HTTP library Nx, Jest, ESLint and TypeScript configuration.                                                                                                                                                 |
| Technical documentation                   |     3 | Authentication and HTTP library READMEs, plus the local `AGENTS.md` addition. Its milestone is older than the explicit pause point and the file stays local.                                                                                            |
| Temporary debugging reports               |     9 | Callback, navigation, SDK state and events, renewal and expiration review files, plus a one-line result note. Eight contain auth-related material. The files stay local.                                                                                |
| Sensitive or unnecessary files            |     1 | Editor preferences in `.vscode/settings.json` add final newline and trailing whitespace settings and reformat color preferences. The file stays local.                                                                                                  |
| Incomplete or experimental implementation |     6 | Draft permission monitor, four diagnostic component and service files, and a mock API. Related wiring and the route-specific test are omitted from the staged versions.                                                                                 |

The nine reports were reviewed as potentially sensitive. The scan found no common JWT, private key, GitHub credential or AWS credential pattern in them, the staged additions, or the existing local auth commit. The review files contain implementation and fixture data and are excluded as a whole. The worktree copy also preserves the experimental diagnostics, whose API client uses `127.0.0.1` while the interceptor trusts the exact `localhost` origin. Matching ports do not make those origins equivalent.

## Checkpoint commits

The existing `6dc6ffd` commit is the branch base. The checkpoint groups the approved changes into four commits.

1. `fix(auth): harden callback evidence and session recovery (CO-14, CO-17)` covers the authentication library, authorization and guard tests, authentication README and library compiler settings.
2. `feat(http): add HTTP error classification and notifications (CO-14)` covers `shared/http-infrastructure/` and its root import mapping.
3. `feat(shell): integrate protected navigation and RBAC (CO-15, CO-17)` covers shell composition, session and notification UI, Products loading, the adjusted browser fixture and TypeScript project references.
4. `docs(engineering): record the auth and RBAC checkpoint (CO-17, CO-19)` captures this index and the 27 topic pages.

## Child pages

- [Project inception, business requirements and architecture](01-project-inception-and-architecture.md)
- [Angular and Nx workspace creation](02-angular-and-nx-workspace.md)
- [Native Federation and microfrontend architecture](03-native-federation-and-microfrontends.md)
- [Shell layout, responsive UI, Signals and theme management](04-shell-layout-signals-and-theme.md)
- [Shared libraries and dependency management](05-shared-libraries-and-dependencies.md)
- [Jest, unit testing, integration testing and code coverage](06-jest-integration-and-coverage.md)
- [Observability and global error handling](07-observability-and-global-error-handling.md)
- [Docker installation and Keycloak configuration](08-docker-and-keycloak-configuration.md)
- [OAuth 2.0, OpenID Connect and Authorization Code Flow with PKCE](09-oauth-oidc-and-authorization-code-pkce.md)
- [Authentication contracts and provider strategy pattern](10-authentication-contracts-and-provider-strategy-pattern.md)
- [AuthStore and AuthFacade architecture](11-authstore-and-authfacade-architecture.md)
- [Authentication initialization, login and logout](12-authentication-initialization-login-and-logout.md)
- [Access tokens, refresh tokens and token lifecycle](13-access-tokens-refresh-tokens-and-token-lifecycle.md)
- [HTTP interceptors and trusted API validation](14-http-interceptors-and-trusted-api-validation.md)
- [Concurrent token renewal and single-flight request handling](15-concurrent-token-renewal-and-single-flight-request-handling.md)
- [Session generation and stale asynchronous operation protection](16-session-generation-and-stale-asynchronous-operation-protection.md)
- [Session expiration and reauthentication](17-session-expiration-and-reauthentication.md)
- [Authentication callback validation and transaction state](18-authentication-callback-validation-and-transaction-state.md)
- [19. Deep linking and secure return URL management](19-deep-linking-and-secure-return-urls.md)
- [20. Angular route guards and protected microfrontend loading](20-angular-route-guards-and-protected-mfe-loading.md)
- [21. RBAC, permissions and AuthorizationService](21-rbac-permissions-and-authorization-service.md)
- [22. Permission guards and Access Denied page](22-permission-guards-and-access-denied.md)
- [23. RBAC router integration and race-condition testing](23-rbac-router-integration-and-race-condition-testing.md)
- [24. GitHub Actions, CI/CD and deployment](24-github-actions-ci-cd-and-deployment.md)
- [25. Engineering troubleshooting and root cause analysis](25-engineering-troubleshooting-and-root-cause-analysis.md)
- [26. Architecture decision records](26-architecture-decision-records.md)
- [27. Current implementation checkpoint and remaining roadmap](27-current-checkpoint-and-remaining-roadmap.md)
