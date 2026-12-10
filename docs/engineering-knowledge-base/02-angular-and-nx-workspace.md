# Angular and Nx workspace creation

**Status — implemented.** Git tracks the Angular and Nx workspace, application and E2E projects, strict TypeScript and plugin-driven task configuration. Creation commands and original generator transcripts are historical evidence unavailable.

## Requirements and design

CommerceOps needs a consistent way to build independently runnable Angular applications, share tooling, discover dependencies and run tests without relying on a globally installed CLI. Engineers need a locked dependency tree and a way to identify which applications and libraries a change may affect.

**High-level design**

```text
Root npm workspace → Nx project graph → Shell, Products, shared libraries
                                      └→ Shell and Products E2E projects
```

**Low-level design**

```text
package-lock.json → local Node dependencies → Nx plugins
nx.json + project declarations + plugin inference → resolved targets
tsconfig.base.json → strict shared defaults and source aliases
Resolved target → executor → output / report → cache when configured
```

**Task sequence**

```text
Engineer → npm: select workspace-local Nx binary
Nx → Graph plugins: discover projects, executors and inputs
Nx → Executors: run requested targets in dependency order
Executors → Engineer or CI: report exit code and output
```

## Implementation and configuration evidence

1. `d99529a` added the Nx starter, CI scaffold, npm lockfile and root TypeScript configuration.
2. `2ca83e4` created both Angular applications and the corresponding E2E projects with Jest, Playwright, ESLint and SCSS. Generator defaults in `nx.json` preserve these choices.
3. `d238287` added the shell production entry file replacement. `0b4469a` and `6dc6ffd` introduced shared project boundaries and aliases. This checkpoint adds `http-infrastructure`.

| Path                                                                  | Responsibility                                                                  |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `package.json`, `package-lock.json`                                   | npm toolchain, Angular 22.2.x, Nx 24.0.0 and transitive versions                |
| `nx.json`                                                             | Plugins, generator defaults, named inputs and cache/dependency defaults         |
| `tsconfig.base.json`                                                  | Strict TypeScript targeting ES2022 and workspace source aliases                 |
| `commerceops-shell/project.json`, `commerceops-products/project.json` | Angular/federation target details. Plugin inference adds to these declarations. |
| `.github/workflows/ci.yml`                                            | Node 24, clean npm install, quality gates and artifacts                         |

Excerpt from `nx.json`:

```json
"@nx/angular:application": {
  "e2eTestRunner": "playwright",
  "linter": "eslint",
  "style": "scss",
  "unitTestRunner": "jest"
}
```

The exact CI-configured commands include `npm ci`, `npx nx run-many -t build --parallel=2` and `npx nx run-many -t typecheck --parallel=2`. `npm exec nx -- show projects --json` and `npm exec nx -- show project commerceops-shell --json` are project-inspection commands. The [checkpoint verification](README.md#checkpoint-verification) records actual invocations and results. The generated README's sample `packages/pkg1` is illustrative. Neither the initial create-workspace invocation nor the exact application generation commands are recoverable.

## Troubleshooting and trade-offs

In Git history the Products E2E runner and static server inherited shell port 4200. Commit `ab4387d` updates the Products readiness/base URLs and server port to 4201. The original terminal output is historical evidence unavailable. Nx inference failures today should be diagnosed by comparing resolved project output to on-disk declarations, because fixing a nominal project file alone can miss an inferred target.

Nx centralizes caching and dependency queries. Plain npm scripts reduce frameworks and onboarding complexity in a smaller repository but require teams to maintain affected selection and task dependencies themselves. Separate repositories favor stronger versioned contracts and decentralized ownership, with more integration CI and duplicated setup. Cache inputs govern reliability and cost. Misdeclared environment or file inputs can make results misleading. Lockfiles, strict flags and scoped paths improve repeatability but still require runner and OS alignment.

[CO-3](https://kritisuman.atlassian.net/browse/CO-3) · [CO-19](https://kritisuman.atlassian.net/browse/CO-19) · [Nx starter](https://github.com/sumankriti/commerceops-frontend/commit/d99529a) · [Angular workspace](https://github.com/sumankriti/commerceops-frontend/commit/2ca83e4) · [Port alignment](https://github.com/sumankriti/commerceops-frontend/commit/ab4387d)

## Foundational and advanced interview questions

1. **What is an Nx project?** A project is a graph node with a source root, dependencies and resolved targets. CommerceOps models applications, E2E projects and shared libraries separately.
2. **What is an executor?** It is the implementation of a target. The Native Federation build executor delegates to the configured Angular application build target.
3. **How is a target inferred?** Plugins inspect matching project tool configuration such as Jest config. The resolved configuration combines plugin output and explicitly declared options.
4. **Why run Nx through npm?** It selects the workspace version so a developer and CI evaluate the same configuration format. A global installation can silently diverge.
5. **What does the lockfile contribute?** It records exact package resolution and integrity. `npm ci` validates the lock before installation and avoids recomputing a different dependency tree.
6. **What is a named input?** It is a reusable set of files or other values relevant to a task hash. CommerceOps filters tests and test tooling from production build inputs.
7. **How is the project graph different from the task graph?** One captures code/project relationships. The other expands requested targets and task dependencies into the sequence Nx can execute.
8. **Why is strict TypeScript useful here?** State and route contracts become compile-time checked across shared libraries. Runtime validation remains necessary for provider claims and any other external data.
9. **What is the purpose of separate E2E projects?** They make browser startup, reported results and application dependencies explicit, while permitting faster unit tasks without launching browsers.
10. **What does affected execution optimize?** It narrows work to changed projects and graph dependents. The result is only as sound as the selected Git range and graph/input definitions.

## Principal Engineer scenarios

1. **How do you prevent CI cache reuse across incompatible build environments?** Identify values that alter output, add them to the task hash or build an invariant artifact, invalidate affected caches and verify clean results with the same lockfile.
2. **How would you rename the shell project without breaking its consumers?** Enumerate inferred targets, Playwright dependencies, shell output paths and manifests before renaming, then verify all existing entry points and CI references.
3. **How would you manage two Angular majors in the same workspace?** Inspect dependency and singleton constraints first. Split migration phases or runtime boundaries and prove browser compatibility before advertising independent upgrades.
4. **How do you debug a missing Nx test target when a config exists?** Query the resolved project and plugin patterns, ensure workspace dependencies installed correctly and inspect the owning configuration before modifying build definitions.
5. **How do you correct affected selection in a shallow GitHub checkout?** Ensure CI has both Git refs and merge base. Confirm lookup against repository state before skipping projects, and run the complete gate when provenance is uncertain.
6. **How would you resolve divergent npm versions across engineering machines?** Document the workspace's npm and Node baseline, enforce it in CI and settle the installed versions before diagnosing TypeScript or lockfile errors.
7. **How do you find why a change in app A rebuilds app B?** Trace the graph for real source dependencies or broad shared input patterns. Tighten inputs only after showing cached and uncached outputs agree.
8. **How would you diagnose a build that only fails locally?** Compare filesystem case sensitivity, lockfile integrity, Node versions and environment. Reproduce with an uncached target and isolate the first idempotent failure.
9. **How do you restore a lint boundary rule that silently stopped applying?** Run the resolved lint target, verify matched file extensions and ESLint rule composition, then add a minimal boundary violation fixture in rule testing.
10. **What would you do if a team proposed Nx cache as a release artifact store?** Keep release provenance and rollback independent of an expendable build cache. Sign and promote immutable artifacts through a separate publication path.

## Challenging follow-ups

1. **Can a TypeScript alias substitute for a package-manager dependency?** It resolves source imports in this integrated layout. A published package still needs explicit dependency metadata and build/runtime resolution.
2. **Why might a library have a test target but no build target?** The library may be consumed as source. Tests can run on files directly while Angular bundles sources into its applications.
3. **Does cache reuse replace test evidence?** It proves a prior result for the same declared hash. A fresh execution is stronger for an audit of local environment and untracked evidence.
4. **Is `skipLibCheck` inconsistent with strict typing?** It skips declaration-file checking, improving time while relying on external type declarations. Application sources remain governed by strict flags.
5. **How do you prevent generated architecture from becoming convention by accident?** Review project boundaries and defaults explicitly, document their rationale, and add tooling only when the team can validate the convention in pull requests.
