# Shared libraries and dependency management

**Status — implemented for source-integrated libraries.** Shared Angular authentication, HTTP-infrastructure and observability source entry points exist. Cross-deployment shared auth ownership and independent library packaging remain pending.

## Requirements and design

Common platform contracts must have clear owners and stable import paths. The shell needs provider-independent auth and shared HTTP error handling. Features should remain independently testable. Dependencies must build reproducibly and library callers should avoid reaching into implementation folders.

**High-level design**

```text
Angular shell → @org/authentication → OIDC client and Angular runtime
Angular shell → @org/http-infrastructure → Angular HTTP and RxJS
@org/observability → Logger and console transport
Products feature → Angular runtime, with its own feature sources
```

**Low-level design**

```text
TypeScript path alias → shared/{library}/src/index.ts → public contracts
Nx project declarations and plugins → graph and test/lint execution
Root npm manifests → locked external dependencies
Native Federation config → runtime sharing of selected external packages
```

**Module consumption sequence**

```text
Shell source → library alias: request exported symbol
TypeScript → entry point: resolve type and source
Nx → graph: record project dependency where resolved
Angular bundler → application artifact: compile used library modules
```

## Evidence and configuration

1. `0b4469a` added `shared/observability` and the root source alias.
2. `6dc6ffd` added `shared/authentication`, its public exports/contracts and exact OIDC dependency `22.0.3`. The shared library owns provider wiring and identity/session models.
3. The current checkout adds `shared/http-infrastructure`, a third alias, Angular HTTP error classification, notification coordination and context markers.
4. Shell TypeScript includes the auth and HTTP source dependencies. Products' federation exposure stays independently runnable. Dedicated shared source mappings in both federation files remain commented.

Excerpt from `tsconfig.base.json`:

```json
"paths": {
  "@org/observability": ["./shared/observability/src/index.ts"],
  "@org/authentication": ["./shared/authentication/src/index.ts"],
  "@org/http-infrastructure": ["./shared/http-infrastructure/src/index.ts"]
}
```

Each `shared/*/src/index.ts` is a library entry point. `eslint.config.mjs` configures `@nx/enforce-module-boundaries` with `enforceBuildableLibDependency` and broad wildcard tag allowance. Relevant library project declarations use empty tags. The current setup provides Nx boundary tooling and source organization. A stronger domain tag dependency matrix is a future architectural policy.

## Verification and technical choices

Root CI declares `npm ci`, `npx nx run-many -t lint -- --max-warnings=0`, and `npx nx run-many -t test --parallel=2`. The library READMEs document their `nx test` targets. The [checkpoint verification](README.md#checkpoint-verification) records resolved projects, commands and measured results. No original package-install transcript or dependency-resolution incident is identifiable in Git. Historical evidence unavailable for the exact install invocations.

Source-integrated libraries support atomic changes and lower packaging overhead, in exchange for compiling them into consumers. Publishable packages enforce explicit compatibility and permit independent upgrades, while raising release, registry and support costs. Runtime sharing is separate from source reuse. An Angular singleton package still requires explicit provider ownership across distinct injector trees. Protect security-sensitive contracts from deep imports and keep token-bearing values outside generic application state and logs. Balance bundle reuse against coordinated version requirements.

[CO-3](https://kritisuman.atlassian.net/browse/CO-3) · [CO-14](https://kritisuman.atlassian.net/browse/CO-14) · [CO-18](https://kritisuman.atlassian.net/browse/CO-18) · [Shared observability](https://github.com/sumankriti/commerceops-frontend/commit/0b4469a) · [Shared authentication](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd)

## Foundational and advanced interview questions

1. **What makes something a reusable library?** It exposes a stable public contract, owns its invariants, and can be tested independently. Sharing a folder with unrelated helpers does not establish ownership.
2. **What is a public entry point?** A narrow list of supported exports. The `@org/authentication` alias targets the library index while implementation modules stay organized behind it.
3. **What is the difference between a source alias and a published package?** A TypeScript alias maps paths in this workspace. A published package needs declared exports, packaged output, versions and package-manager resolution.
4. **What protects dependency direction?** Project graph enforcement and explicit import policies. CommerceOps enables the rule, with permissive tag constraints leaving room for stricter ownership rules.
5. **Why separate authentication and HTTP infrastructure?** Provider/session policy and generic HTTP error handling have different reasons to change. The shell combines their interceptors at its composition root.
6. **Why pin an OIDC package exactly?** Callback evidence depends on observed event and storage behavior. An upgrade should be reviewed through installed-SDK regression tests.
7. **How can shared libraries increase coupling?** Adding all feature-specific options to a generic library creates a central dependency and forces unrelated consumers to coordinate releases.
8. **What differentiates runtime and compile-time sharing?** Compilation can bundle the same source independently. Federation runtime sharing decides whether compatible external modules resolve to a common loaded instance.
9. **Why keep the observability transport separate?** Logger event creation and filtering can stay stable while delivery changes. It permits a local console transport and separately governed production export.
10. **How does tree shaking relate to an index barrel?** Named exports can be optimized when modules are pure, but side effects or broad chained imports can retain code. Measure output before claiming elimination.

## Principal Engineer scenarios

1. **How do you unwind a feature deep import into the auth strategy?** Move necessary behavior to the public facade or contract, measure affected projects, and enforce the import boundary so provider changes do not silently break the feature.
2. **How do you upgrade the OIDC dependency after a security fix?** Capture failing dependency behavior with synthetic fixtures, test the replacement SDK against expected callback order and storage contract, then lock and verify the candidate.
3. **How should an independently bootstrapped remote access authentication?** Define whether remote auth is delegated, sequenced or standalone. Test actual injector boundaries and avoid passing credentials through arbitrary shared channels.
4. **How do you review an expensive dependency added to a shared library?** Examine package inclusion in host and remote chunk reports, use allowed public exports or alternate transport, and justify the cost against its capabilities.
5. **How do you break a dependency cycle between auth and HTTP?** Move neutral interfaces to the true owning layer or use the composition root to connect them. Check runtime order independently of TypeScript type-only edges.
6. **What does it take to make a shared library independently publishable?** Require a versioned API, independent build/test, dependency declarations, changelog, ownership and distribution controls before adding external consumption.
7. **How do you investigate unexpectedly large lockfile churn?** Validate the workspace npm and Node versions, inspect resolved dependency provenance and isolate intentional lock changes in a reviewable commit.
8. **How do you respond to a compromised upstream dependency?** Stop promoting affected artifacts, identify deployed graph versions from lock and build metadata, update through a trusted source and verify all consumers fresh.
9. **How do you safely reduce CI execution with affected detection?** Confirm Nx records public alias dependencies and explicit build dependencies where necessary. Only narrow execution after example changes traverse all relevant consumers.
10. **How do you evaluate different Angular versions across applications?** Inventory shared DI and singleton assumptions. Decide on staged compatibility, full coordination or isolation before turning off strict sharing.

## Challenging follow-ups

1. **Does a source alias guarantee Nx sees an edge?** It can expose one when the graph resolver detects the import. Verify the project graph and account for dynamic or implicit dependencies.
2. **Why avoid a fully generic shared utilities library?** Ownership and change impact become ambiguous. A small, durable domain contract offers reviewable scope and lower coupling.
3. **Can a central package export raw provider authentication details?** It can technically, but it broadens the security surface and hardens dependency coupling. Export only the application contract needed by consumers.
4. **Why use wildcard project tags if enforcing boundaries?** That is a current permissive baseline. Meaningful enforcement of domain directions requires deliberately designed tags and constraints.
5. **Does monorepo source sharing eliminate semver?** It simplifies atomic compatible changes within one repository. Independently deployed artifacts and external consumers still need a compatibility contract.
