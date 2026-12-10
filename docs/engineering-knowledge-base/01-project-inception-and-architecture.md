# Project inception, business requirements and architecture

**Status — implemented for the frontend foundation.** Angular shell, responsive layout, Products remote and shared libraries exist. The current checkout adds authentication and RBAC integration. Backend services, GraphQL, production platform operation and permission-aware navigation verification remain pending.

## Requirements and design

CommerceOps gives commerce operators a common entry point for dashboards and product workflows while allowing business domains to evolve independently. The shell should provide consistent navigation, authentication feedback and remote failure handling. An unauthorized user should be prevented from entering a protected route. Any data service must enforce authorization independently of browser navigation.

Functional requirements are a shell-owned dashboard, an independently runnable Products feature, a public sign-in entry point and permission decisions on relevant routes. Non-functional requirements include strict TypeScript, responsive keyboard navigation, bounded vendor failure, individually testable domains, reproducible build inputs and safe handling of operator session data.

**High-level design**

```text
Operator → Angular shell → Dashboard
                        ├→ Products remote → Future commerce API
                        └→ OIDC identity provider
Operator → Browser loads independently built host and remote assets
```

**Low-level design**

```text
main.ts → Native Federation bootstrap → Angular application providers
         → Router → ShellLayout → ProductsPage lazy loader
         → AuthFacade → AuthStore and OidcAuthStrategy
         → HTTP infrastructure → Trusted API transport
```

**Protected Products sequence**

```text
Operator → Shell Router: select Products
Router → AuthFacade and AuthorizationService: resolve session and permission
Router → Native Federation: lazy-load the exposed component when allowed
Router → ShellLayout: render Products or an appropriate recovery view
```

## Repository evidence in chronological order

1. `d99529a` recorded the Nx starter and generic README.
2. `2ca83e4` added the shell, Products app, shared UI layout, federation and application test projects.
3. `1f22104`, `e717f59`, `ab4387d` and `75fb792` evolved local and CI verification.
4. `d238287` introduced production federation selection. `0b4469a` added the shared observability primitives.
5. `6dc6ffd` added the shared authentication layer. The checkpoint's shell wiring, HTTP boundary, route protection and RBAC are evidenced by the current tree, with commit publication subject to checkpoint approval.

| Source                                                   | Responsibility                                                                                        |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `commerceops-shell/src/app/app.routes.ts`                | Route ownership, guarded navigation and remote fallback                                               |
| `commerceops-products/src/app/pages/products-page.ts`    | Exposed Products feature                                                                              |
| `shared/authentication/src/lib/facade/auth.facade.ts`    | Session-facing application boundary                                                                   |
| `commerceops-shell/public/federation.manifest.prod.json` | Production remote entry address                                                                       |
| `AGENTS.md`                                              | Engineering constraints and planned platform stack. Its displayed milestone predates this checkpoint. |

Excerpt from the Products federation configuration:

```js
exposes: {
  './ProductsPage': './commerceops-products/src/app/pages/products-page.ts',
},
```

## Verification and troubleshooting

The tracked workflow declares `npm ci`, `npx nx run-many -t test --parallel=2` and `npx nx run-many -t build --parallel=2`. They establish the configured verification entry points. The [checkpoint verification](README.md#checkpoint-verification) carries the observed local commands and results. Historical evidence unavailable for original inception discussions, generator invocations, GitHub job totals, operational SLOs and production deployment outcomes.

Git diff `ab4387d` records the Products Playwright target and readiness URL changing from the shell's port 4200 to Products' port 4201 and the Products static server moving to match. This is a confirmed configuration mismatch and fix. The original error log is historical evidence unavailable.

## Architecture decisions and production implications

A modular Angular shell with lazy in-process libraries would reduce deployment coordination and cross-origin failure modes. Runtime federation adds independent publication and recovery but creates a public host–remote compatibility contract. A separate page or iframe can isolate failure and styling more strongly, with costs in navigation cohesion, accessibility and session integration. The chosen Products component exposure offers a small integration surface and allows standalone development.

The shell owns browser session state and authorization feedback. API authorization, data storage, GraphQL and an operational delivery platform require separate evidence. Keep static artifact delivery cacheable, constrain remote origins, avoid sending user identity into failure telemetry and distinguish host failure from feature failure. Each deployed remote adds storage/CDN, compatibility and support costs. Permission-aware navigation monitoring is the paused verification checkpoint.

[CO-3](https://kritisuman.atlassian.net/browse/CO-3) · [CO-14](https://kritisuman.atlassian.net/browse/CO-14) · [CO-15](https://kritisuman.atlassian.net/browse/CO-15) · [CO-16](https://kritisuman.atlassian.net/browse/CO-16) · [CO-17](https://kritisuman.atlassian.net/browse/CO-17) · [CO-18](https://kritisuman.atlassian.net/browse/CO-18) · [CO-19](https://kritisuman.atlassian.net/browse/CO-19) · [Nx workspace foundation](https://github.com/sumankriti/commerceops-frontend/commit/2ca83e4) · [Production federation](https://github.com/sumankriti/commerceops-frontend/commit/d238287) · [Authentication foundation](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd)

## Foundational and advanced interview questions

1. **What business problem does the shell solve?** Operators get consistent session, navigation and recovery behavior across domains. Features can focus on commerce workflows while the shell orchestrates cross-cutting concerns.
2. **What is a domain boundary here?** Products owns its displayed capability and release artifact. The shell owns the route and the decision to activate it. Future backend ownership needs a separate contract.
3. **Why use a monorepo for multiple artifacts?** One source revision can change contract and consumers atomically. Deployment separation still requires separate artifact publication and version compatibility.
4. **What makes a frontend microfrontend independent?** Products can run and build independently and exposes a feature entry point. Independence diminishes when it consumes unstated host internals or credentials.
5. **Which quality attributes shape the architecture?** Deployment autonomy, accessibility, fault isolation and secure session handling drive design. Each needs observable acceptance criteria, such as remote outage fallback or no unauthorized API success.
6. **How does HLD differ from LLD?** HLD names operator-facing boundaries and integrations. LLD assigns movements such as route matching and auth generation checks to concrete components and functions.
7. **Where does backend authorization sit?** At every protected data operation. Shell guards reduce accidental entry and provide useful feedback, while the resource owner authoritatively enforces policy.
8. **What is independently scalable here?** Cacheable shell and remote files can scale through static delivery. Identity and APIs have separate traffic and load characteristics and require separate reliability evidence.
9. **When is native federation unjustified?** One team delivering a cohesive product with synchronized releases gains little from separate runtime artifacts. Angular lazy routes can retain source modularity with fewer rollout failure modes.
10. **What is architecture drift?** Claims about system boundaries no longer match source or operations. Track the route, artifact manifest, server enforcement and evidence in the same checkpoint review.

## Principal Engineer scenarios

1. **How do you recover when Products deploys a breaking Angular change?** Pin known-compatible artifacts, restore the previous manifest mapping, verify the standalone remote and replay a host–remote contract test before reopening rollout.
2. **What criteria justify approving separate remotes for several teams?** Score release independence, data ownership and operational maturity. Add boundaries only where a domain can own testing, accessibility and incidents.
3. **How do you investigate sign-in loops when Products is healthy?** Trace browser routing, callback evidence and provider errors as distinct stages. Reproduce with a sanitized synthetic session and keep Products release work separate.
4. **How would you control CDN cost as each feature deploys independently?** Compare request counts and transferred bytes by artifact. Prefer content-addressed immutable files and size budgets, and revisit delivery separation for low-value domains.
5. **How would you review a proposal for one shared mutable store?** Start from required cross-domain signals, expose a narrow contract and document who can write. Keep product domain state private to avoid coupled releases and data leakage.
6. **How do you secure data access from a standalone Products URL?** Verify that the standalone remote cannot obtain privileged data without its own authorized data path. Define its standalone operating mode under CO-18.
7. **How would you isolate a Products incident during a peak sale?** Preserve shell and dashboard availability, route the remote failure to a bounded fallback, and keep a tested rollback pointer and ownership runbook.
8. **How do you respond when CI passes but the live IdP fails?** Unit coverage proves local contracts. Combine deployment smoke checks, provider health and a known-good test realm to catch runtime configuration drift.
9. **How would you challenge API authorization based on client role labels?** Require server verification of issuer, intended audience and permission policy. Use browser state only for presentation and optimistic navigation.
10. **How would you present actual production readiness to leadership?** Report observed results per layer, clearly name dev-only integration and missing operations evidence, then scope release to demonstrated paths and open dependencies.

## Challenging follow-ups

1. **If everything ships from a monorepo, who owns rollback?** Artifact ownership determines who restores the prior version, and shell operators must be able to restore a manifest mapping independently.
2. **Can loading remote code expose a security surface even without API access?** Yes. Remote scripts execute with host privileges. Deployment provenance, origin controls and artifact review belong in the threat model.
3. **How do you tell auth failures from a remote outage?** Compare auth decisions before initiating federation with module-load classification. A failed guard is a policy outcome, whereas a compatible authenticated request can expose infrastructure failure.
4. **Is route-based domain ownership enough?** Only for frontend development. APIs, data lifecycle, operational ownership and access reviews need their own explicit allocation.
5. **Which metric would disprove the federation design?** Frequent synchronized rollbacks or dominant remote cold-start latency would show that release independence or performance targets are missing. Compare against a modular single-artifact baseline.
