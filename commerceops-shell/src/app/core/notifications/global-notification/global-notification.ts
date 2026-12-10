
import {
  Component,
  ChangeDetectionStrategy,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';

import {
  takeUntilDestroyed,
} from '@angular/core/rxjs-interop';

import {
  ErrorNotificationService,
  type HttpErrorEvent,
} from '@org/http-infrastructure';

interface ActiveNotification {
  readonly id: number;
  readonly event: HttpErrorEvent;
}

@Component({
  selector: 'co-global-notification',
  standalone: true,
  templateUrl: './global-notification.html',
  styleUrl: './global-notification.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlobalNotification {

  private readonly notificationService =
    inject(ErrorNotificationService);

  private readonly destroyRef =
    inject(DestroyRef);

  private readonly notificationDurationMs = 5000;

  private notificationSequence = 0;

  private dismissTimer:
    ReturnType<typeof setTimeout> | null = null;

  private readonly activeNotification =
    signal<ActiveNotification | null>(null);

  protected readonly notification =
    this.activeNotification.asReadonly();

  constructor() {
    this.notificationService.notifications$
      .pipe(
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(event => {
        this.showNotification(event);
      });

    this.destroyRef.onDestroy(() => {
      this.clearDismissTimer();
    });
  }

  private showNotification(
    event: HttpErrorEvent
  ): void {

    this.clearDismissTimer();

    const id = ++this.notificationSequence;

    this.activeNotification.set({
      id,
      event,
    });

    this.dismissTimer = setTimeout(() => {

      if (this.activeNotification()?.id === id) {
        this.dismiss();
      }

    }, this.notificationDurationMs);
  }

  protected dismiss(): void {
    this.clearDismissTimer();
    this.activeNotification.set(null);
  }

  private clearDismissTimer(): void {

    if (this.dismissTimer !== null) {
      clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
  }
}
