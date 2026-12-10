# 25. Engineering troubleshooting and root cause analysis

**Status:** Implemented diagnostics and documented historical fixes are available. A durable production incident record, hosted monitoring, and final regression remain pending or have historical evidence unavailable. Use the [verification ledger](README.md#checkpoint-verification) for the exact local scope.

## Business requirement

When authentication, remote delivery or HTTP recovery fails, CommerceOps engineers should locate the failing boundary, limit impact, and establish evidence of the fix without collecting secrets or overstating verification.

- Functional requirements include reproducible steps, a redacted timeline, clear classification of auth and dependency outcomes, source and test traceability, and follow-up ownership.
- Non-functional requirements include stable decision codes, low-cardinality telemetry, safe diagnostic retention, test isolation, and a distinction between historical reports and independently observed runs.

## Architecture

HLD. Troubleshooting crosses provider, shell, federation, API and build layers. Evidence should record transitions and boundaries so a downstream symptom does not become the root cause by default.

```mermaid
flowchart LR
  Symptom --> Timeline
  Provider --> Timeline
  ShellRouter --> Timeline
  RemoteLoader --> Timeline
  HTTPPipeline --> Timeline
  GitAndCI --> Timeline
  Timeline --> MinimalReproducer --> Cause --> Correction --> Verification
```

LLD. HTTP infrastructure wraps the downstream pipeline, classifies failure, publishes a redacted application event and rethrows the original outcome to the caller.

```mermaid
flowchart LR
  Request --> GlobalInterceptor --> DownstreamInterceptors --> Transport
  Transport -->|terminal failure| GlobalInterceptor
  GlobalInterceptor --> Classifier --> HttpErrorEventService --> Notification
  GlobalInterceptor --> OriginalErrorToCaller
```

```mermaid
sequenceDiagram
  participant U as User
  participant S as Shell
  participant F as Remote loader
  participant T as Test harness
  U->>S: Navigate to Products
  S->>F: Import ProductsPage
  T->>S: Reproduce permission change during import
  S->>S: Recheck original session and permission
  S-->>U: Cancel or render legitimate fallback
  T->>T: Assert navigation result, rendered view and loader calls
```

## Chronology and source

1. [e717f59](https://github.com/sumankriti/commerceops-frontend/commit/e717f59) identifies the Playwright runner's missing browser executable and adds explicit Chromium installation. [75fb792](https://github.com/sumankriti/commerceops-frontend/commit/75fb792) later comments out Playwright execution and installation.
2. [0b4469a](https://github.com/sumankriti/commerceops-frontend/commit/0b4469a) added structured logging and federation diagnostics. [6dc6ffd](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd) added the auth lifecycle foundation.
3. CO-14 records handling for cached-session false positives and stale generations. CO-15 records protected navigation verification and existing build warnings. CO-16 records a user-reported Keycloak checklist. Detailed original incident timelines, raw logs, and reproduction command history are historical evidence unavailable. [CO-14](https://kritisuman.atlassian.net/browse/CO-14?focusedCommentId=10000), [CO-15](https://kritisuman.atlassian.net/browse/CO-15?focusedCommentId=10001), [CO-16](https://kritisuman.atlassian.net/browse/CO-16?focusedCommentId=10002).

| Boundary          | Symptom or historical finding                                           | Cause and corrective mechanism supported by evidence                                                                                                        |
| ----------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hosted runner     | Browser executable missing                                              | Workflow evidence records a missing runner dependency. Explicit browser installation was added and later commented out along with E2E.                      |
| OIDC callback     | Existing authenticated state could satisfy a callback check             | Session state and callback acceptance are distinct. Compare captured generation and require SDK-validated transaction evidence before restoring a bookmark. |
| Native Federation | Products remote failure or missing export                               | The loader checks the exposed export and offers a local fallback if access still holds. A concrete production outage is historical evidence unavailable.    |
| Navigation        | Permission or session changes during deferred work                      | Current route eligibility changes after a check. Revalidate during the transition and check navigation ownership before canceling.                          |
| Build             | Native Federation entrypoint and style-budget warnings recorded in Jira | CO-15 records warnings on a passing build. Exact previous diagnostic text or a completed warning fix is historical evidence unavailable.                    |

| File                                                                                             | Responsibility                                                                                                 |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `shared/observability/src/lib/logger.ts`                                                         | Log threshold, normalization and transport dispatch. Review callers before copying a diagnostic error message. |
| `shared/http-infrastructure/src/lib/interceptors/global-error.interceptor.ts`                    | Global terminal error classification and event publication.                                                    |
| `commerceops-shell/src/app/app.routes.spec.ts`                                                   | Hold remote loading and change auth or permissions at explicit boundaries.                                     |
| `commerceops-shell/src/app/core/auth/auth-navigation-coordinator/auth-navigation-coordinator.ts` | Classify validated callback outcomes without exposing their values.                                            |
| `.github/workflows/ci.yml`                                                                       | Active quality checks and visible historical configuration decisions.                                          |

Repository excerpt from the global error interceptor. The event publishes classification, method and timestamp.

```typescript
errorEventService.publish({
  error: applicationError,
  method: request.method,
  timestamp: Date.now(),
});
```

## Verification, alternatives and limits

The checkpoint ledger provides exact commands and counts. Historical test reports in Jira include 864 passing for CO-14 and 890 passing with a Chromium smoke 1/1 for CO-15. Existing debug dumps are local supporting material and require separate review before sharing. There is no basis for a fresh production incident conclusion from a regression fixture. [Verification ledger](README.md#checkpoint-verification).

Developer console logs are quick to add but difficult to govern and correlate. Structured events create a reusable decision model but still require redaction and safe transport configuration. Full distributed traces improve attribution where backed by suitable infrastructure, with event volume, sampling, retention and privacy costs. Keep health metrics low-cardinality and separate identity-bearing audit systems from generic telemetry. Test suites should exercise failure boundaries deterministically, and runbooks should state who owns authorizing production diagnostics.

## Interview preparation

### Foundational and advanced questions

1. **What is the difference between symptom and root cause?** A symptom is an observable effect such as a remote fallback. The cause is a supported fault in a causal chain, such as a missing exposed module in the approved artifact.

2. **How do you document an incident with partial evidence?** Separate observed facts, tested hypotheses and unavailable evidence. Preserve dates, environment, command scope and attribution so later readers can verify decisions.

3. **What counts as a minimal reproducible case?** Capture the necessary initial conditions and action sequence. CommerceOps can reproduce many auth race cases locally with a controlled generation or deferred promise.

4. **Why preserve the original HTTP error for callers?** The notification system provides general feedback, while the requesting feature may need specific form or retry handling. Rethrowing retains normal error contracts.

5. **Why distinguish remote fallback from auth cancellation?** Operators and incident responders need to know whether an eligible dependency failed or a session no longer owns the action. Mixing them obscures cause and can show misleading UI.

6. **How do you redact an auth timeline?** Record stage names, outcome codes, durations and internal synthetic correlation. Avoid raw authentication data, provider URL query values, tokens and private identity values.

7. **How do a browser test and Router integration test complement each other?** The former covers document lifecycle, network and browser behavior. The latter gives deterministic timing, route identity and rendering assertions for rare races.

8. **What is a useful lint warning severity discussion?** A warning may signal technical debt or a concrete risk. Record its type, location and exact gate result before deciding whether to defer or fail the checkpoint.

9. **Which part of a temporary report is source evidence?** A source excerpt can help trace behavior. An unstructured dump without run identity or results cannot establish that a test ran or passed.

10. **What is a reliable status taxonomy?** Record implemented for source evidence, verified for an observed and scoped result, proposed for a design option, and pending for unfinished evidence or work.

### Principal Engineer scenarios

1. **A normal refresh sends users to Auth Error. Where do you start?** Compare callback classification and router history handling before inspecting provider response semantics. Add a safe fixture with an ordinary URL and confirm initialization preserves the route.

2. **Only a cached-session callback fails. How do you narrow scope?** Hold existing provider session status constant, vary registered callback evidence and assert acceptance only for the correct transaction and generation. Separate SDK validation from shell navigation.

3. **Products fails on one account only. Do you page the remote team first?** Check route policy, the loader's authorization boundary and the remote import outcome before assuming remote availability. Assign incident ownership from the first confirmed failing dependency.

4. **A developer pastes a credential in a diagnostic report. How do you handle it?** Stop publication, restrict access, follow the incident process to invalidate the exposed credential, and make a clean evidence summary without its contents.

5. **Why would a hosted Playwright test fail when local works?** Check browser installation, worker network, dependency startup, published artifact path and reused local servers. Compare clean runner configuration with actual tool logs.

6. **Error notifications appear twice after a retry. How do you test?** Trace interceptor ordering and mark original versus retried requests. Assert that only terminal outcomes reach notification when the retry succeeded or has an expected recovery policy.

7. **An unexplained spike occurs after a manifest update. What evidence correlates it?** Break out fallback events by shell release and approved remote version, then compare fetch and export failure rates. Roll back the affected manifest if the release policy permits it.

8. **A team asks you to mark CO-17 Done because all unit tests pass. What do you require?** Match acceptance scenarios to evidence. Mounted permission revocation and live identity mappings still need their own verification.

9. **How would you define a post-fix rollout gate?** Establish a deterministic regression, run the relevant local and CI matrix and use a scoped production smoke under approved authority. Set observable success and rollback conditions.

10. **A tool returns exit zero alongside build warnings. What do you report?** Report successful exit and enumerate warnings and affected targets. Preserve budget or entrypoint concerns as follow-up and avoid claiming a warning-free build.

### Follow-up and cross-questions

1. **How can ConsoleTransport increase incident risk?** Error messages may contain confidential input and are visible to anyone who can access the console output. Classify or redact data before delivery.

2. **Why not copy the original request URL into events?** It may include customer identifiers and auth callback values. The current global event can carry a bounded error class and method without the URL.

3. **Does live provider evidence prove every browser behavior today?** It supports only the dated scenarios and observed environments. A new browser, configuration or checkpoint needs scoped execution evidence.

4. **When is source history better than a build report?** It is authoritative for what changed and how workflow is configured. A run report is needed to establish actual runtime behavior and results.

5. **What metric would you use for monitor readiness?** Record post-revocation protected-view exit and duplicate redirect outcomes in deterministic scenarios first. A production convergence measure can later track time since the browser observed changed claims.
