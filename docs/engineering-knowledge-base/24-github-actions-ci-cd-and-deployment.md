# 24. GitHub Actions, CI/CD and deployment

**Status:** A GitHub Actions quality workflow and development/production federation build configurations are implemented. The committed workflow leaves Playwright install and execution commented out. Release automation, an independently verified deployment and checkpoint CI run are pending or lack historical evidence. See the [verification ledger](README.md#checkpoint-verification) for local outcomes.

## Business requirement

Changes should be reproducible, quality-gated and independently releasable while the shell still handles a failing remote. A release must preserve the production remote contract, receive authorization and expose enough deployment identity for rollback.

- Functional requirements include pinned dependency installation via the lockfile, formatting, lint, unit tests, builds, type checks, coverage and readable failure artifacts.
- Non-functional requirements include bounded runner time, least privilege, immutable build outputs, reproducible environment configuration, and useful separation between build failure and deployment failure.

## Architecture

HLD. GitHub Actions is currently a quality gate. Delivery is a separate boundary. The shell production artifact contains a manifest used at runtime to locate the deployed Products artifact.

```mermaid
flowchart LR
  Source[GitHub main or PR] --> CI[GitHub Actions quality]
  CI --> Reports[Coverage artifacts]
  CI --> ShellBuild
  CI --> ProductsBuild
  ShellBuild -. approval and publish outside observed workflow .-> Host
  ProductsBuild -. independent publish .-> RemoteHost
  Host -->|manifest lookup| RemoteHost
```

LLD. Node 24 and npm install the locked graph. Nx targets compile/test task projects and the coverage step publishes scoped reports.

```mermaid
flowchart LR
  Checkout --> SetupNode24 --> NpmCi
  NpmCi --> Formatting --> Lint --> Jest --> Build --> Types --> Coverage
  Coverage --> Artifacts
  ShellMainProd --> FederationManifestProd --> ProductsRemoteEntry
```

```mermaid
sequenceDiagram
  participant G as GitHub
  participant C as CI runner
  participant N as Nx
  participant H as Production shell
  participant P as Products host
  G->>C: Push or pull request targeting main
  C->>N: Install workspace and run quality targets
  N-->>C: Build status and reports
  Note over C,H: Artifact publication requires a separate release step
  H->>P: Resolve production remote entry
  P-->>H: Versioned remote metadata and chunks
```

## Chronology and source

1. [2ca83e4](https://github.com/sumankriti/commerceops-frontend/commit/2ca83e4) introduced the workspace, followed by LCOV changes in [1f22104](https://github.com/sumankriti/commerceops-frontend/commit/1f22104).
2. [e717f59](https://github.com/sumankriti/commerceops-frontend/commit/e717f59) separated quality gates, documented a missing browser executable, installed Chromium in the workflow and removed the configured Nx Cloud distribution steps. [ab4387d](https://github.com/sumankriti/commerceops-frontend/commit/ab4387d) made E2E/static server configuration changes.
3. [75fb792](https://github.com/sumankriti/commerceops-frontend/commit/75fb792) recorded instructions to install Chromium, Firefox and WebKit while commenting out the install and run steps. [d238287](https://github.com/sumankriti/commerceops-frontend/commit/d238287) added the shell's production entry point and manifest.
4. CO-15 recorded a successful local production build and one local Chromium test with a test provider. CO-19 tracks final regression and documentation. Historical GitHub run logs and deployment approval records are unavailable. [CO-15 evidence](https://kritisuman.atlassian.net/browse/CO-15?focusedCommentId=10001), [CO-19](https://kritisuman.atlassian.net/browse/CO-19).

| File                                                     | Responsibility                                                                                |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `.github/workflows/ci.yml`                               | Main push and pull-request quality checks, coverage upload and optional Playwright reporting. |
| `commerceops-shell/src/main.prod.ts`                     | Runtime production federation initialization and bootstrap.                                   |
| `commerceops-shell/public/federation.manifest.prod.json` | Maps the Products remote name to a Vercel URL in the observed configuration.                  |
| `commerceops-shell-e2e/playwright.config.mts`            | Starts shell and Products and lists Chromium, Firefox and WebKit.                             |
| `commerceops-products-e2e/playwright.config.mts`         | Isolated Products smoke and local/static process configuration.                               |

Repository excerpt from active workflow steps.

```yaml
- name: ESLint Quality Gate
  run: npx nx run-many -t lint -- --max-warnings=0
- name: Run Jest Unit Tests
  run: npx nx run-many -t test --parallel=2
```

Other exact workflow commands are `npm ci`, `npx nx format:check --base=origin/main --head=HEAD`, `npx nx run-many -t build --parallel=2`, `npx nx run-many -t typecheck --parallel=2` and `npx nx test commerceops-shell --coverage --runInBand --skip-nx-cache`. The Products coverage command substitutes `commerceops-products`. These are configuration evidence. The [verification ledger](README.md#checkpoint-verification) gives actual local execution commands and results.

## Failures, fixes and verification

The historical workflow notes a missing browser executable. Adding an explicit install matches a runner image that lacks Playwright binaries. Installing only Chromium cannot satisfy the other two projects in a full browser matrix. Later commit content disables both browser steps, so the current pipeline does not establish three-browser coverage. CO-15 notes Native Federation entrypoint and style-budget warnings. The exact historical runner output, latest Actions conclusions, and any AWS or Vercel rollout commands are historical evidence unavailable in the checkout. A remote URL in a manifest establishes configuration only.

## Alternatives, operational considerations and limits

A single bounded job is easy to inspect and can delay independent feedback. Affected work and parallel browser matrices speed diagnosis as the workspace grows but add runner expense, cache partitioning and dependency configuration. Deploying shell and Products together reduces compatibility states while coupling release cadence. Independent immutable artifacts need verified version compatibility, additive API contracts, manifest promotion, monitoring and rollback. Protect deployment authority with narrowly scoped identities, protect environment secrets and publish sanitized artifacts. The current Node version, paths and manifest are concrete configuration. CI activation of E2E, deployment automation and actual cross-environment acceptance remain open evidence.

## Interview preparation

### Foundational and advanced questions

1. **Why install with npm ci?** It consumes the lockfile and fails on manifest drift. This improves reproduction between developer machines and an ephemeral runner.

2. **Why does the formatting check need Git history?** The configured Nx command compares origin/main and HEAD. A shallow checkout can omit Git objects or references needed to compute the intended range.

3. **What is the role of zero lint warnings?** A strict quality gate can prevent style and potential correctness issues from accumulating. Local checkpoint lint must be labeled distinctly if it omits the warning threshold.

4. **Is coverage output an acceptance test?** Coverage indicates which code executed and can enforce minima. Critical auth race and failure semantics still require behavior-specific assertions.

5. **What does an Nx cache key need to capture?** It needs all inputs that can affect the task, including source, relevant configuration, lockfile and environment where those change output.

6. **Why do Playwright tests need both browser packages and binaries?** The JavaScript test runner controls external browser executables. CI needs binaries and appropriate system libraries for each configured Playwright browser.

7. **What is a federation manifest?** It maps the shell's logical remote names to runtime endpoints. It is a deployment boundary that can change availability even when the shell build succeeds.

8. **Why keep build and deployment separate?** Build proves an artifact can be generated under a controlled toolchain. Deployment adds environment, authority, routing and smoke verification that need distinct evidence.

9. **What workflow permission is visible?** The main workflow declares contents read. Shipping artifacts to infrastructure would need different scoped authorization and often separate environment governance.

10. **What does retaining logs cost?** It consumes storage and review effort and may preserve sensitive data. Coverage is configured for seven-day retention, and browser diagnostic retention should follow sensitivity and incident needs.

### Principal Engineer scenarios

1. **A workflow title claims it installed all browsers. How do you validate?** Review the exact committed YAML and job logs. The recorded patch comments out the all-browser command and test run, so title alone is insufficient.

2. **An Actions build passed but Vercel serves a stale remote. What do you inspect?** Compare release IDs, manifest URL, artifact content, cache headers and runtime remote entry. Validate hosted behavior before treating build success as delivery evidence.

3. **How would you implement shell-safe rollback?** Keep old immutable remote artifacts available and store versioned manifests. Roll back to a compatible pair and verify routes and OIDC redirects in a scoped smoke.

4. **The mock IdP smoke exposes a screenshot with sensitive data. What changes?** Use synthetic principals, limit captured stages and redact output before uploading artifacts. Review tool traces because they can contain headers and callback query values.

5. **The monorepo CI starts hitting 30 minutes. How do you triage cost?** Identify target critical path and cache misses, classify work into unit/build/browser gates and make independent steps parallel where practical. Track runner cost and end-to-end latency together.

6. **Playwright passes locally on an existing server but flakes in Actions. Why?** Existing local processes can hide missing startup dependencies. Compare webServer commands, readiness URLs, port conflicts and CI browser installation against a fresh runner.

7. **Can a feature checkpoint push be expected to start this workflow?** The YAML targets main pushes and PRs into main. Without a PR or another workflow configuration, branch push alone does not imply this CI run.

8. **A product team demands instant deploy on merge. What conditions matter?** Require immutable version compatibility, deployment authority, clear SLO and rollback evidence. Keep sensitive environment changes and production credentials outside unchecked PR paths.

9. **A branch uses a new Node and Nx combination. How would you validate compatibility?** Reproduce Node setup, lockfile install, inferred targets and browser checks in a clean environment. Capture tool versions and native dependency status in evidence.

10. **The configured production endpoint is publicly reachable. Does that authorize browser data access?** The remote asset can be public while business data uses an authenticated, authorized API. Guard navigation and validate runtime contract independently of the asset origin.

### Follow-up and cross-questions

1. **Why could format:check against origin/main on a push to main be weak?** Depending on how refs resolve on the runner, the base and head may already point to the same revision. Verify range semantics and consider an explicit previous SHA or merge-base policy.

2. **What does failure artifact upload prove about E2E?** It proves only the upload stage ran under its condition. With E2E steps disabled, no new browser result should be inferred from artifact configuration.

3. **Would Nx Cloud solve deployment evidence?** Task caching and CI coordination affect build execution. Deployment evidence still needs provenance, environment and post-publish verification.

4. **Should a production manifest be configured before availability checks?** A candidate manifest can be generated first. Promote it only after compatibility and hosted asset integrity checks on the intended remote.

5. **How would you set retry policy for browser flakes?** Capture trace on the initial retry, track flake owners and limit retries. Retries can provide diagnosis but should not mask deterministic contract failures.
