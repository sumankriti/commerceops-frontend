# Jest, unit testing, integration testing and code coverage

**Status — implemented.** Tests exist across the applications and shared libraries. Jest coverage gates are configured for the shell. Browser integration tests are available as local Nx targets, while the tracked CI steps to run Playwright are commented out.

## Requirements and design

The project needs fast feedback on auth state, policy and shell UI, integration evidence for SDK/Router behavior, and browser evidence for composition. Regression output must state which environments and test doubles were used. CI should retain inspectable coverage artifacts and enforce thresholds consistently.

**High-level design**

```text
Commit → Nx → Jest specs for shell, Products and libraries
            ├→ Coverage text, HTML and LCOV
            └→ Playwright → browser plus configured application servers
```

**Low-level design**

```text
jest.config.ts → Nx Jest projects → per-project jest.config.cts
Angular test setup → zoneless TestBed and targeted browser API test doubles
SDK integration → installed OIDC client + Angular HTTP testing backend
Browser integration → real shell and remote + routed synthetic identity provider
```

**Test sequence**

```text
Runner → Jest: load project config and Angular environment
Test → Application boundary: arrange scenario and invoke behavior
HTTP test backend or Router harness → Test: deliver controlled asynchronous outcome
Jest → CI: report assertions and optional coverage
```

## Repository chronology and configuration

1. `2ca83e4` added application Jest and Playwright setups.
2. `1f22104` added LCOV reporting for both apps and expanded Products tests.
3. `e717f59` split CI targets and added explicit Chromium installation in the workflow version at that commit. A comment records a missing browser executable.
4. `ab4387d` moved Products E2E base/readiness and static service away from the shell's port. `75fb792` comments out browser provisioning and E2E execution in the current workflow.
5. `6dc6ffd` added authentication unit coverage. The current checkpoint adds the installed-SDK callback spec, broader Router races and a shell browser integration using generated test identity fixtures.

Coverage settings from `commerceops-shell/jest.config.cts`:

```js
coverageThreshold: {
  global: {
    statements: 80,
    branches: 75,
    functions: 80,
    lines: 80,
  },
},
```

| Path                                                                 | Responsibility                                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------- |
| `commerceops-shell/jest.config.cts`                                  | Thresholds, Jest Angular transforms, text/HTML/LCOV           |
| `commerceops-products/jest.config.cts`                               | Products coverage reporting                                   |
| `commerceops-shell/src/test-setup.ts`                                | Zoneless TestBed and matchMedia test double                   |
| `shared/authentication/src/lib/strategies/oidc-callback.sdk.spec.ts` | Installed SDK and local test fixtures                         |
| `commerceops-shell-e2e/src/example.spec.ts`                          | Real browser navigation, intercepted provider transport       |
| `.github/workflows/ci.yml`                                           | Quality gates and upload of coverage artifacts for seven days |

## Verification and troubleshooting

Current configured commands include `npx nx run-many -t test --parallel=2`, `npx nx test commerceops-shell --coverage --runInBand --skip-nx-cache`, and `npx nx test commerceops-products --coverage --runInBand --skip-nx-cache`. Git history contains the former Chromium install command `npx playwright install --with-deps chromium`. A commented instruction lists Chromium, Firefox and WebKit. Historical evidence unavailable for the original workflow logs and their counts. Original missing-browser and port mismatch symptoms are attributed to checked-in workflow comments and changes. The [checkpoint verification](README.md#checkpoint-verification) contains current actual results.

Isolation makes state transitions and cancellation interleavings deterministic. Installed-SDK tests catch dependency behavior that a stub may hide. Browser tests detect integration and accessibility behavior outside TestBed but cost more runtime and setup. A local routed provider tests browser redirects and SDK exchange without live availability; it cannot verify deployed IdP configuration. Global coverage percentages are useful floors and must be supplemented with intentional negative-path and race assertions. Keep synthetic identities and signed fixture tokens inside test scope and keep any provider failure payload out of artifacts.

[CO-14](https://kritisuman.atlassian.net/browse/CO-14) · [CO-16](https://kritisuman.atlassian.net/browse/CO-16) · [CO-19](https://kritisuman.atlassian.net/browse/CO-19) · [Jest LCOV](https://github.com/sumankriti/commerceops-frontend/commit/1f22104) · [Browser provisioning history](https://github.com/sumankriti/commerceops-frontend/commit/e717f59) · [Current E2E comments](https://github.com/sumankriti/commerceops-frontend/commit/75fb792)

## Foundational and advanced interview questions

1. **What does a unit test prove?** It proves a defined behavior under controlled collaborators. It normally cannot establish correct integration with an SDK, server or deployment.
2. **What is the installed-SDK callback test boundary?** It exercises the real dependency with a synthetic browser URL and Angular HTTP test backend. It confirms relevant behavior without requiring live Keycloak.
3. **What does branch coverage reveal?** It reports execution of decision outcomes, so uncovered error or deny routes can remain visible even when a positive path covers many lines.
4. **Why use a real Router harness?** Angular route matching, activation and navigation cancellation depend on router timing. Testing the guard function alone does not prove the host wired it to the correct phase.
5. **What is LCOV?** It is a machine-readable coverage report used by reporting tools. CommerceOps also keeps console and HTML views for human review.
6. **What do zoneless Angular setups affect?** Fixture stability and signal-driven rendering are observed without depending on Zone-based scheduling. Tests should await the intended render or state outcome explicitly.
7. **Why use controlled promises for a race?** Tests can settle operations in a reproducible sequence, such as logout before an old response resolves. Fixed sleeps introduce timing sensitivity.
8. **Why test each deny outcome separately?** Timeout, missing session and missing permission have different recovery paths. A single expected rejection would miss incorrect route or telemetry behavior.
9. **What is the value of one browser navigation across real artifacts?** It demonstrates runtime module composition and rendered DOM under actual browser loading, which module mocks deliberately omit.
10. **Why separate verification result history from configuration?** A test target existing or appearing in CI proves capability. A timestamped result and environment are the evidence it executed.

## Principal Engineer scenarios

1. **How do you respond when a live Keycloak upgrade breaks callback but tests pass?** Inspect installed-SDK event assumptions, add a controlled compatibility scenario, verify a real realm separately and delay publication until both boundaries agree.
2. **How would you fix a flaky Router test based on a fixed delay?** Make readiness and resolution explicit via harness or deferred controls, exercise both outcomes, and retain strict navigation and remote-load assertions.
3. **How do you investigate a drop in coverage after adding tests?** Identify new executed/unexecuted positive and denial branches, verify inclusion matches application sources, and write meaningful assertions for newly reachable behavior.
4. **How do you recover a CI browser test that cannot find its executable?** Compare configured browser projects and installed binaries, align the provisioning matrix, and run the Playwright target with its actual server and artifact requirements.
5. **How do you detect a shell browser test hitting the wrong app?** Assert unique server identifiers/ports and the rendered feature, verify the Playwright readiness probe points to the expected artifact, and control process reuse.
6. **How do you handle sensitive fixture data appearing in a screenshot or log?** Review artifact sensitivity and reporter capture, remove raw values from diagnostics, retain synthetic-only fixtures and apply appropriate lifecycle and access controls.
7. **How do you reduce CI time that doubled after adding a remote?** Measure Nx task, Jest worker and browser time separately. Use affected targets and pass browser checks under controlled concurrency while retaining full periodic verification.
8. **How do you identify a test that still passes against outdated requirements?** Map assertions to acceptance criteria and failure modes, verify representative negative cases, and require the owner to review changed business semantics.
9. **How do you harden a mock token endpoint that accepts every exchange?** Make the fixture assert transaction inputs and expected authorization response behavior, then keep the live provider verification as a distinct layer.
10. **How do you report exact test counts across distinct environments?** Provide exact totals per suite and runtime, identify retries, skips and browser variants, and retain clear provenance for historical versus fresh evidence.

## Challenging follow-ups

1. **Can 100 percent coverage prove security?** It measures execution, not assertions or adversarial input quality. Validate invariants with well chosen negative and asynchronous cases.
2. **When should a Jest test avoid mocks?** When behavior depends on implementation details of an installed integration, such as SDK events. Keep network inputs controlled at the nearest boundary.
3. **Can CI tests be skipped because local verification passed?** Local results have different environment provenance. A release gate can require its own reproducible result on the artifact or runner that will be promoted.
4. **Why compare command exit status with result text?** A coverage threshold or setup error can make a run fail after all individual assertions pass. The result needs both.
5. **How do you prove a browser test exercised the remote instead of fallback UI?** Assert the actual exposed component is visible and the fallback is absent, with a real local remote manifest mapping.
