# Observability and global error handling

**Status — implemented for browser logging and HTTP failure notification.** The shared logger and console transport exist, and the shell presents classified HTTP failures. Central production telemetry, distributed traces and operations dashboards remain proposed.

## Requirements and design

Operators need actionable feedback when a request or remote fails. Feature code should retain control over individual request outcomes. Global handling must reduce duplicate notifications and avoid revealing tokens, URLs or diagnostic payloads to users.

Functional requirements are browser global error listener registration in both apps, normalized HTTP error categories, a presentation policy, suppression for opted-out requests, and a dedicated unavailable view for federation failures. Non-functional requirements cover redaction, bounded notification volume, deterministic expiration, isolated testability and availability during a partial outage.

**High-level design**

```text
Angular browser error listeners → Angular default handling
HTTP request pipeline → Error classifier → Error events → Shell notification
Products federation load failure → Console diagnostic → RemoteUnavailable
Shared Logger → Configured transport(s), currently console implementation
```

**Low-level design**

```text
globalErrorInterceptor → classifyHttpError
                      ├→ HttpErrorEventService → ErrorNotificationService
                      │                      → category filter and throttle
                      └→ rethrow original failure → caller
GlobalNotification → latest notice signal → dismiss timer → clear on destroy
```

**Failure sequence**

```text
API or transport → Interceptor: request fails
Interceptor → Classifier: classify controlled category and message
Interceptor → Event stream: publish safe event
Notification policy → Shell component: emit allowed nonduplicate event
Interceptor → Request caller: deliver original error
```

## Repository chronology and evidence

1. `2ca83e4` introduced bootstrap error handling and the shell's remote-unavailable view.
2. `0b4469a` added structured `Logger`, severity threshold, timestamp, application/feature fields, normalized error and console transport. The current federation loader still calls browser console directly.
3. The checkpoint adds HTTP classifiers, event and notification services, an app-level interceptor, and the shell's global notification component. The auth-specific interceptors remain separate in `@org/authentication`.

| Path                                                                                      | Responsibility                                                         |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `shared/observability/src/lib/logger.ts`                                                  | Severity filtering and event emission to registered transports         |
| `shared/observability/src/lib/transports/console.transport.ts`                            | Routes severity to browser console methods                             |
| `shared/http-infrastructure/src/lib/interceptors/global-error.interceptor.ts`             | Classifies and emits while preserving caller error                     |
| `shared/http-infrastructure/src/lib/classifiers/http-error.classifier.ts`                 | Safe categories for network, client, rate, server and unknown outcomes |
| `shared/http-infrastructure/src/lib/services/error-notification.service.ts`               | Policy and per-category deduplication                                  |
| `commerceops-shell/src/app/core/notifications/global-notification/global-notification.ts` | Rendering, latest notification and five-second dismissal               |
| Both `src/app/app.config.ts` files                                                        | Register browser global error listeners                                |

Excerpt from the HTTP interceptor:

```ts
errorEventService.publish({
  error: applicationError,
  method: request.method,
  timestamp: Date.now(),
});

return throwError(() => error);
```

The notification service uses a configured nonnegative deduplication interval and a 5,000 ms fallback. `SKIP_GLOBAL_ERROR` opts a request out of global classification. The logger can include supplied error messages; callers must control inputs. The SDK's own logs are disabled in its mapper because they can include sensitive callback and token data.

## Verification, failures and alternatives

The observability and HTTP library READMEs document `nx test observability` and `nx test http-infrastructure`, and CI declares `npx nx run-many -t test --parallel=2`. The [checkpoint verification](README.md#checkpoint-verification) contains fresh commands and results. Source specs model failed federation loading, unknown payloads, a network status of zero, error rethrow and notification floods. Historical evidence unavailable for production incident logs, trace backend or retention settings, and original error/output text.

Component-only error UI provides context but duplicates policy across features. Global middleware gives consistency but must preserve local actions, respect error ownership and avoid exposing raw data. A production telemetry backend enables correlation and aggregate detection while adding sampling, queues, storage expenses and privacy obligations. Define bounded cardinality, privacy-safe fields, exporter failure isolation and retention before adopting it.

[CO-14](https://kritisuman.atlassian.net/browse/CO-14) · [CO-15](https://kritisuman.atlassian.net/browse/CO-15) · [CO-19](https://kritisuman.atlassian.net/browse/CO-19) · [Structured logger foundation](https://github.com/sumankriti/commerceops-frontend/commit/0b4469a)

## Foundational and advanced interview questions

1. **How do logs, metrics and traces differ?** Structured logs describe individual events, metrics summarize observations and traces connect stages across operations. The repository implements local logging and UI errors, leaving central signals to future work.
2. **Why normalize errors?** Stable categories drive safe messages and policy without depending on upstream error wording or sensitive server payloads.
3. **Why rethrow after publishing?** A request caller can recover or mark form state using its original failure. Notification must not turn an unsuccessful request into a success.
4. **What does status zero mean?** Angular uses it for browser/network transport failures. It is a broad category, so diagnose DNS, CORS and connectivity separately from numerical HTTP errors.
5. **What is notification deduplication?** Similar repeated messages are suppressed within one category window. Distinct request outcomes still reach their callers.
6. **What should logging redact?** Tokens, authentication codes, raw callback addresses, authorization headers, sensitive request bodies and identity data not needed for diagnosis.
7. **Why inject a transport?** Emission and delivery have different scaling and failure behavior. A console-style transport can be replaced or supplemented without rewriting severity comparisons.
8. **How do global browser listeners differ from HTTP interceptors?** Listeners handle unhandled browser errors and promise rejections. Interceptors only see failure behavior in Angular's HTTP pipeline.
9. **Why keep authorization cancellation out of remote fallback?** An auth or permission decision has a different recovery path and incident owner from a CDN or module import failure.
10. **What does an error's transient flag mean?** Conditions may recover with time. Retry decisions also depend on request semantics, idempotency, timing budget and owner-specific policy.

## Principal Engineer scenarios

1. **How do you manage a flood of repeated request errors during an outage?** Bound UI notification frequency, keep errors visible to feature handling, and aggregate low-cardinality telemetry with sampling and per-feature health views.
2. **How do you address sensitive customer information in error telemetry?** Remove credential-bearing or identity fields, establish source-safe event shapes, audit delivery surfaces and verify that malformed responses cannot bypass redaction.
3. **Why might an operator see a 401 toast after successful token recovery?** Verify interceptor ordering and where the final error is observed. Emit user notification only for the unresolved outcome owned by global policy.
4. **How do you support different feature error behavior within global policy?** Preserve local recovery and use request context to opt out where appropriate. Keep shared classification stable so monitoring remains comparable.
5. **How should the application behave when a telemetry exporter throws?** Keep application operations independent of exporter success, add bounded isolation and test transport failure. Current console implementation is synchronous.
6. **How do you diagnose invalid Products metadata returned with HTTP 200?** Diagnose transport plus content/compatibility status, capture a safe release identifier and show remote-specific recovery without polluting auth metrics.
7. **How do you quantify and reduce latency after a telemetry rollout?** Measure parsing, queue pressure, network export and device overhead. Sample, batch and drop within a designed budget.
8. **How do you meet a requirement for tamper-resistant audit history?** Keep audit events server-owned with access controls, retention and provenance. Browser console output is an operational debugging signal.
9. **How do you handle different error notices that replace each other too quickly?** Evaluate whether a single latest-message slot matches operator needs, and test coalescing or a bounded queue for different categories.
10. **How do you align applications that classify the same API code differently?** Define a shared error category contract and compare consumer behavior, then align relevant statuses while preserving application-specific recovery.

## Challenging follow-ups

1. **Can sanitized structured logs still identify a user?** Yes, repeated identifiers and contextual combinations can be identifying. Prefer scoped correlation values, permission limits and documented retention.
2. **Would you place a trace identifier in every toast?** Use an opaque support reference if it aids troubleshooting. Keep raw trace payloads and auth details invisible to end users.
3. **Why record deduplication before emission?** The RxJS event can synchronously reenter the handler. Reserving the category timestamp first preserves the invariant under reentrancy.
4. **Are global error classifications equivalent to monitoring alerts?** They support product behavior. Alerting needs measured expectations, aggregation and service ownership across environments.
5. **Can a caller depend on catching the original error instance?** The interceptor rethrows the same value. The normalized event is parallel presentation data and has a different contract.
