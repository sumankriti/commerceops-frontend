
import {
    Injectable,
    inject,
    DestroyRef,
  } from '@angular/core';

  import {
    takeUntilDestroyed,
  } from '@angular/core/rxjs-interop';

  import { Subject } from 'rxjs';

  import type {
    HttpErrorEvent,
  } from '../contracts/http-error-event';

  import type {
    ApplicationErrorCategory,
  } from '../contracts/application-error';

  import {
    HttpErrorEventService,
  } from './http-error-event.service';

  import {
    ERROR_NOTIFICATION_CONFIG,
  } from '../tokens/error-notification-config.token';

  import {
    shouldNotifyError,
  } from '../policies/error-notification.policy';

  @Injectable({
    providedIn: 'root',
  })
  export class ErrorNotificationService {

    private readonly eventService =
      inject(HttpErrorEventService);

    private readonly destroyRef =
      inject(DestroyRef);

    private readonly config =
      inject(ERROR_NOTIFICATION_CONFIG);

    private readonly notificationSubject =
      new Subject<HttpErrorEvent>();

    private readonly lastNotificationAt =
      new Map<ApplicationErrorCategory, number>();

    private readonly windowMs =
      Number.isFinite(
        this.config.deduplicationWindowMs
      ) &&
      this.config.deduplicationWindowMs >= 0
        ? this.config.deduplicationWindowMs
        : 5000;

    readonly notifications$ =
      this.notificationSubject.asObservable();

    constructor() {
      this.eventService.errors$
        .pipe(
          takeUntilDestroyed(this.destroyRef)
        )
        .subscribe(event => {
          this.handleError(event);
        });

      this.destroyRef.onDestroy(() => {
        this.notificationSubject.complete();
        this.lastNotificationAt.clear();
      });
    }

    private handleError(
      event: HttpErrorEvent
    ): void {

      const category = event.error.category;

      if (!shouldNotifyError(category)) {
        return;
      }

      const now = Date.now();

      const previous =
        this.lastNotificationAt.get(category);

      if (
        previous !== undefined &&
        now >= previous &&
        now - previous < this.windowMs
      ) {
        return;
      }

      // Record ownership before synchronous emission.
      this.lastNotificationAt.set(
        category,
        now
      );

      this.notificationSubject.next(event);
    }
  }
