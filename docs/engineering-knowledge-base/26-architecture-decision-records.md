# 26. Architecture decision records

**Status:** Retrospective records of decisions visible in source and Jira. Each record states whether the design is implemented, verified, proposed or pending. Formal original approval dates and historical design review minutes are historical evidence unavailable.

## Business requirement

CommerceOps engineering teams need durable decisions that explain why key boundaries exist, what alternatives were considered retrospectively, how a decision can fail, and what evidence warrants revisiting it.

- Functional requirements include stable decision names, source and issue traceability, alternative trade-offs, ownership boundaries, and measurable follow-up.
- Non-functional requirements include accurate provenance, consistent terminology, links to evidence and limited duplication between topical pages and decision records.

## Architecture

HLD. Decisions flow from platform boundaries to verifiable evidence. The parent epic owns overall auth alignment, and individual tickets carry acceptance state.

```mermaid
flowchart LR
  Goals --> ShellAndRemote
  Goals --> IdentityProvider
  Goals --> ClientAuthPolicy
  Goals --> APIEnforcement
  ShellAndRemote --> RegressionEvidence
  IdentityProvider --> RegressionEvidence
  ClientAuthPolicy --> RegressionEvidence
  APIEnforcement --> RegressionEvidence
  RegressionEvidence --> JiraAndKnowledgeBase
```

LLD. The auth decisions converge in the provider contract, state facade, transaction gate and permission predicates.

```mermaid
flowchart LR
  Strategy --> AuthFacade
  AuthStore --> AuthFacade
  AuthFacade --> CallbackCoordinator
  TransactionStore --> CallbackCoordinator
  AuthFacade --> AuthorizationService
  AuthorizationService --> Guards
  Guards --> ProductsLoader
```

```mermaid
sequenceDiagram
  participant T as Change author
  participant D as Decision record
  participant R as Reviewer
  participant V as Verification
  T->>D: Capture context and affected boundaries
  T->>R: Submit design and acceptance criteria
  R->>V: Request source and result evidence
  V-->>D: Link verified outcomes and remaining limits
```

## Decisions and chronology

| Decision                                             | Status and evidence                                                                                                                                                                                                                             | Choice and consequences                                                                                                                                                                                                            |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native Federation for the shell and Products         | Implemented in [2ca83e4](https://github.com/sumankriti/commerceops-frontend/commit/2ca83e4) and production-configured in [d238287](https://github.com/sumankriti/commerceops-frontend/commit/d238287). Deployment verification remains pending. | Runtime composition gives teams deployment flexibility and requires compatibility, availability and release ownership. A single build reduces runtime dependencies while coupling delivery.                                        |
| Provider strategy, state store and facade            | Implemented in [6dc6ffd](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd).                                                                                                                                                    | Provider-specific SDK calls stay behind a strategy. Shell consumers receive a focused state and lifecycle API. Direct SDK access reduces initial code and couples provider details across consumers.                               |
| One owner per session operation                      | Implemented in local checkpoint. Fresh execution evidence is in the [verification ledger](README.md#checkpoint-verification).                                                                                                                   | A captured session generation and shared in-flight work prevent late results from replacing current state. A global mutex simplifies reasoning across operations but can delay control flows and has different retry semantics.    |
| Transaction-owned navigation and callback acceptance | Verified in historical CO-14 and CO-15 evidence. [CO-14](https://kritisuman.atlassian.net/browse/CO-14?focusedCommentId=10000), [CO-15](https://kritisuman.atlassian.net/browse/CO-15?focusedCommentId=10001).                                  | Store a short-lived internal destination locally and consume only for the validated transaction. Server-side opaque tracking would expand observability and cross-tab scope at increased deployment and privacy cost.              |
| Trusted HTTP bearing and retry boundaries            | Implemented in the local checkpoint.                                                                                                                                                                                                            | Limit auth handling to explicitly trusted API destinations and conservative retry decisions. Attaching credentials to all requests is simpler to wire but expands trust, and retrying every mutation risks duplicate side effects. |
| Shell authorization and remote load guarding         | Implemented for in-flight shell paths. Active-route monitoring and live entitlement acceptance are pending under [CO-17](https://kritisuman.atlassian.net/browse/CO-17).                                                                        | Typed explicit permissions and match/activation checks centralize UI policy. An API independently authorizes resources. A remote-owned policy would deepen dependencies and duplicate session ownership.                           |
| Hosted remote identity contract and delivery         | Proposed or pending under [CO-18](https://kritisuman.atlassian.net/browse/CO-18) and [CO-19](https://kritisuman.atlassian.net/browse/CO-19).                                                                                                    | Reuse a shell-owned interface for hosted remotes, verify logout propagation and define independent deploy gates. Backend implementation and release approvals remain separate work.                                                |

## Source and configuration

| File                                                                                       | Responsibility                                              |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| `commerceops-shell/federation.config.mjs` and `commerceops-products/federation.config.mjs` | Host and exposed remote contracts.                          |
| `shared/authentication/src/lib/contracts/auth-strategy.ts`                                 | Provider boundary.                                          |
| `shared/authentication/src/lib/facade/auth.facade.ts`                                      | Application lifecycle orchestration.                        |
| `commerceops-shell/src/app/app.config.ts`                                                  | Shell auth, trusted API origin and interceptor composition. |
| `commerceops-shell/src/app/app.routes.ts`                                                  | Routing policy and remote activation checks.                |

Repository excerpt from application providers.

```typescript
withInterceptors([
  globalErrorInterceptor,
  tokenRenewalFailureInterceptor,
  authInterceptor,
  authRecoveryInterceptor,
]);
```

Configuration and policy belong to their consumers in source. The decision record captures intent and how to verify the resulting boundaries. Initial setup commands and original meeting decisions are historical evidence unavailable.

## Failures, verification and revisit triggers

CO-14 explains the consequence of accepting cached session state as callback proof. CO-15 describes warning-bearing successful builds, and CO-16 describes user-reported live browser outcomes. The correction around callback proof rechecks both transaction and owned generation. A manifest or policy setting by itself proves a design choice, and the corresponding run record establishes outcome. [CO-14](https://kritisuman.atlassian.net/browse/CO-14), [CO-15](https://kritisuman.atlassian.net/browse/CO-15), [CO-16](https://kritisuman.atlassian.net/browse/CO-16), [CO-3](https://kritisuman.atlassian.net/browse/CO-3), [verification ledger](README.md#checkpoint-verification).

Revisit generation ownership if future cross-tab requirements demand synchronization. Revisit preloading if remote startup breaches agreed latency budgets and the permission boundary can still hold. Revisit local authorization policy if tenant or object-level rules become unmaintainable. A shared hosted remote contract needs change management and compatibility tests. Add operational evidence before marking any pending decision verified.

## Interview preparation

### Foundational and advanced questions

1. **What makes a useful ADR?** It names the context, chosen option, alternatives, trade-offs, evidence and revisit triggers. It is small enough for reviewers to maintain as implementation evolves.

2. **When should you create an ADR instead of a code comment?** Use an ADR for cross-team or durable architectural impact. Use code comments for local constraints that a maintainer needs while reading code.

3. **How do you reconstruct decisions from Git?** Use exact commit patches and Jira outcomes to establish what is visible. Mark intentions that cannot be recovered as evidence unavailable and label newly discussed alternatives retrospective.

4. **What is the distinction between implemented and verified?** Implementation is present in source. Verification is a dated, scoped observed result tied to reproducible evidence.

5. **Why retain a rejected alternative?** It gives future reviewers the context needed when constraints change. Capturing real trade-offs helps avoid reopening the same debate with stale assumptions.

6. **Why is façade ownership a decision?** It controls dependency direction, provider coupling, logout ownership and state access for host and remote teams.

7. **What architecture characteristics should a decision compare?** Compare threat boundaries, scalability, latency, recovery, change cost and operational staffing. Weight them against a known business need.

8. **Why document the OIDC transaction link?** It crosses provider validation, browser storage and navigation. Its constraints cannot be inferred reliably from a one-line code claim or one test count.

9. **Where does deployment sovereignty live?** Source teams own artifact compatibility, and only approved environment identities should promote or roll back releases. A remote URL does not supply that authority.

10. **When can an ADR be superseded?** When a documented constraint or outcome changes and the team adopts another design. Preserve original evidence and explicitly link the later decision.

### Principal Engineer scenarios

1. **A central team wants separate auth SDKs per remote. How do you review?** Compare lifetime and token audience, session propagation, standalone needs and operational blast radius. Run failure and version-skew experiments before committing the host-to-remote contract.

2. **Two Jira comments disagree with source. How do you resolve it?** Treat comments as dated observations and source as current behavior. Record the mismatch and add focused fresh verification before updating the decision's status.

3. **A microfrontend release frequently breaks import maps. What do you revisit?** Reassess independent release value, compatibility contracts, immutable artifacts and manifest rollout. Compare corrective release gates against temporarily coordinated versioning.

4. **An audit requires immediate authorization revocation. Does the local monitor satisfy it?** The monitor depends on client-visible state and awaits verification. Use a backend policy enforcement design with explicit revocation latency, and document browser response as a separate concern.

5. **Your team needs lower retry latency. Would you merge coordinator work across sessions?** Preserve session isolation even if adding reuse within a generation. Measure the actual bottleneck and compare cached decisions or bounded waiting before widening shared state.

6. **A BFF is proposed. Which documented decisions might change?** Review token storage and exposure, trusted API handling, cookie and CSRF controls, session expiration ownership and return URL state. Compare added infrastructure against the risk and simplicity gains.

7. **Which evidence warrants moving CI browser gates to mandatory?** Prove runner reproducibility, test stability and meaningful coverage against release risks. Record cost, ownership and whether all browsers need every commit.

8. **An engineer wants to record sensitive callback excerpts in an ADR. What do you require?** Replace them with synthetic placeholders and decision states while retaining the code contract. Keep any permitted sensitive forensic evidence in the designated access-controlled system.

9. **One extra permission check impacts every route. How do you evaluate cost?** Benchmark route reasons, number of subscribed consumers and recomputation frequency under realistic navigation. Compare stronger runtime checks with static configuration validation.

10. **A decision owner has left. How do you preserve accountability?** Reassign the owning team in the issue and document acceptance criteria and review cadence. Keep the decision independently understandable through source links and conditions.

### Follow-up and cross-questions

1. **How much code should an ADR duplicate?** Enough to anchor the boundary or invariant, with links to exact implementation. Large excerpts age quickly and obscure the decision.

2. **Should you record cost as an exact number?** Use verified measurements if available and state otherwise as a hypothesis. Separate source-visible configuration from billing or runtime estimates.

3. **How do you decide who can approve an ADR?** Match review authority to impact, involving identity, API, shell, remote and operations owners where their boundaries change.

4. **Why include historical evidence unavailable?** It prevents a retrospective from implying original requirements, commands or approval happened in a way the record cannot verify.

5. **Do ADRs prove the deployed system complies?** They establish design intent and traceability. Deployment provenance and runtime acceptance must appear in separate dated verification records.
