# Docker installation and Keycloak configuration

**Status — verified historically for the 12 manual Keycloak scenarios recorded in Jira CO-16.** The local shell provider configuration is implemented. Docker provisioning, realm export and contemporaneous operational verification are pending repository evidence. A new live run is distinct from installed-SDK and Playwright fixture verification.

## Requirements and design

Operators need a repeatable OIDC identity service for local development and a supported hosted deployment for real use. Developers need tenant/client settings, standard provider endpoints and a way to exercise the auth lifecycle without putting realm credentials in Git. Tests should distinguish a real identity provider from a routed synthetic fixture.

Functional requirements are an OIDC public browser client, correct callback and logout URLs, identity and role claim mapping, and login/renewal/logout behavior. Non-functional requirements include strict issuer validation, secret-free SPA configuration, reproducible provider setup, bounded test downtime and production TLS. A Docker development profile would reduce system-level dependency setup and should keep persistent realm data explicit.

**High-level design**

```text
Browser shell → Local Keycloak realm → Client configuration and user policies
Local container runtime (proposed reproducibility layer) → Keycloak → Persistent realm state
CI/Jest and browser fixture tests → Synthetic provider
```

**Low-level design**

```text
Shell app.config.ts → OidcAuthConfig → mapOidcConfig
                    → authorization, token, JWKS, userinfo, logout and revocation endpoints
                    → Angular OIDC SDK → provider realm
Operator's dev environment → external provider instance on port 8080
```

**Local sign-in sequence**

```text
Shell → Local provider: authorize public client with registered redirect
Provider → Operator: authenticate under realm policy
Provider → Shell: authorization code callback at browser origin
Shell SDK → Provider: exchange over verified endpoint
Provider → Shell SDK: validated identity and session data
```

## Implementation and historical evidence

1. `6dc6ffd` introduced the provider-independent contract, OIDC strategy, claim validation/mapping and exact SDK dependency.
2. The checkout wires the local OIDC client with authority `http://localhost:8080/realms/commerceops`, client ID `commerceops-shell`, exact redirect and logout `http://localhost:4200/`, and scopes `openid profile email`. These are local, non-secret development values.
3. The OIDC mapper builds trusted realm endpoints and keeps issuer and discovery validation enabled. Root task configuration runs tests without requiring a Docker container.
4. Jira CO-16 records 12 manual real-Keycloak scenarios. The issue is Done. The repository has no Dockerfile, Compose file, realm export, original image version or install transcript.

Excerpt from `commerceops-shell/src/app/app.config.ts`:

```ts
provider: 'OIDC',
tenantId: 'commerceops',
authority: 'http://localhost:8080/realms/commerceops',
clientId: 'commerceops-shell',
redirectUrl: 'http://localhost:4200/',
postLogoutRedirectUri: 'http://localhost:4200/',
scopes: ['openid', 'profile', 'email'],
```

| Path                                                                    | Responsibility                                     |
| ----------------------------------------------------------------------- | -------------------------------------------------- |
| `commerceops-shell/src/app/app.config.ts`                               | Local provider inputs                              |
| `shared/authentication/src/lib/mappers/oidc-config.mapper.ts`           | Endpoints, code flow, renewal and issuer flags     |
| `shared/authentication/src/lib/validators/keycloak-claims.validator.ts` | External claims acceptance                         |
| `commerceops-shell-e2e/src/example.spec.ts`                             | Generated synthetic provider fixture               |
| `AGENTS.md`                                                             | Docker and Keycloak in the intended platform stack |

## Troubleshooting, verification and options

Exact historically executed Docker installation, Keycloak startup, realm administration and provider test CLI commands are **historical evidence unavailable**. No Docker or Keycloak provisioning failure and fix can be attributed to a dated diagnostic in the available repository. Source and fixture tests exercise rejected issuer, callback/mismatch and renewal outcomes. The [checkpoint verification](README.md#checkpoint-verification) supplies current local test commands and results. [CO-16 manual evidence](https://kritisuman.atlassian.net/browse/CO-16?focusedCommentId=10002) describes the earlier real-provider check.

A local Docker profile is a proposed reproducibility option. It would pin the image, keep passwords outside tracked artifacts, constrain ports and permit disposable or controlled persistent test state. Running a local installed provider reduces container dependencies but increases version drift. A shared dev environment centralizes maintenance at the cost of availability, data isolation and test scheduling. A managed provider shifts operational duties and cost to vendor services, adding procurement and migration concerns. Production design needs TLS, hardened administration, realm configuration promotion, supported database/backups, service monitoring, and independent API policy.

[CO-14](https://kritisuman.atlassian.net/browse/CO-14) · [CO-16](https://kritisuman.atlassian.net/browse/CO-16) · [CO-18](https://kritisuman.atlassian.net/browse/CO-18) · [OIDC foundation](https://github.com/sumankriti/commerceops-frontend/commit/6dc6ffd)

## Foundational and advanced interview questions

1. **What is a Keycloak realm?** A security and administration boundary for clients, identities and authentication policy. CommerceOps uses a local realm whose issuer is part of token validation.
2. **Why is the browser a public client?** Distributed JavaScript cannot keep a shared secret confidential. The browser relies on PKCE and registered redirect controls for the authorization-code flow.
3. **What belongs in source configuration?** Non-secret inputs such as client ID, issuer and local route configuration. Administrative bootstrap passwords and operational secrets belong in controlled secret storage.
4. **What does Docker add for a developer?** It can isolate dependencies and provide a consistent image/version. Reproducibility also needs realm/client state and documented environment setup.
5. **Why use an exact redirect registration?** It limits where authorization responses can be delivered and aligns the SDK callback configuration with the intended application origin and path.
6. **How do issuer and hostname relate?** The issuer URL is part of the security contract. Reverse-proxy or realm hostname drift can cause otherwise well-formed tokens to be rejected.
7. **What is a JWKS endpoint used for?** It publishes public signing keys so consumers can select a known key and validate signatures. Consumers must connect it to a trusted issuer.
8. **Where should browser origins be configured?** At the provider/client configuration according to allowed environments. Broad origins increase exposure and conceal leaks in environment-specific registration.
9. **Why maintain a fixture alongside a real Keycloak test?** Fixtures improve determinism and coverage of failure cases. A real environment proves provider defaults, networking and registration behavior.
10. **What does the historical CO-16 check establish?** It records manual real-provider scenarios completed previously. Repo configuration and a fresh run are separate evidence needed for reproducible release verification.

## Principal Engineer scenarios

1. **How do you diagnose a fresh laptop failing local Keycloak login?** Verify provider readiness, realm issuer, public-client registration, exact redirect and browser-origin constraints. Compare against sanitized expected settings instead of sharing credentials.
2. **How do you align issuer validation when a development proxy changes hostnames?** Align external issuer, provider proxy settings and app configuration, then verify discovery, callback and logout from the actual browser origin.
3. **How do you restore local provider state when a container restart removes realm users?** Determine whether realm state was ephemeral. Define exported seed versus managed persistent volume, protect backups and add repeatable provisioning verification.
4. **How would you review a proposal to embed a Keycloak admin password in Compose?** Use environment or secret injection with safe defaults and scoped access. Document required variables without values and ensure artifact scanning excludes leaked secrets.
5. **How do you reduce CI cost for tests backed by real Keycloak?** Keep SDK fixtures in the fast path, run dedicated container-backed smoke coverage with bounded provisioning and avoid using a shared mutable realm for parallel tests.
6. **How do you keep verification available during a provider signing-key rotation?** Verify consumers can refresh trusted JWKS and retain valid keys for expected overlap. Alert on verification failures and run a rehearsal in a nonproduction realm.
7. **How do you respond to a production SPA artifact with localhost IdP settings?** Block publication through environment validation, use explicit approved runtime configuration and test the exact artifact against its approved issuer.
8. **How do you diagnose inconsistent role claims between test users?** Inspect realm/client role mapping, expected audience and token claims through a controlled diagnostic. Test role policy from safe claim shapes and avoid posting token payloads.
9. **How do you diagnose a provider rollout that only disrupts fresh login?** Distinguish fresh authorization from renewal and logout in metrics. Roll back the provider or client config through a staged operational process after isolating the failing flow.
10. **How do you compare managed identity with self-hosted Keycloak?** Evaluate control, integration constraints, compliance, support, upgrades and on-call cost. Make migration and provider-independent application contracts explicit.

## Challenging follow-ups

1. **Does a running provider container prove identity is ready?** No. A process can be alive before its database, realm, client and keys are ready. Use a realm-aware verification and a real flow.
2. **Can the Products app point to the same public client as the shell?** Only after designing and validating its origin, redirects, tenancy and ownership model. Independent microfrontend auth is still pending.
3. **How would you prove a test used real Keycloak?** Preserve environment identity, provider version and sanitized flow evidence. A browser network route fixture intentionally substitutes for the provider.
4. **Why avoid using a realm export as the only backup?** Exports may omit operational state and can contain sensitive data. Choose supported backups for the deployment and test restoration.
5. **Would a successful discovery request validate all configuration?** It confirms one endpoint and maybe issuer metadata. Browser redirects, exchange, claim shape, renewal and logout each need their own evidence.
