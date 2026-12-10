import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import { AuthFacade } from '@org/authentication';

@Component({
  selector: 'co-session-expiration-dialog',
  standalone: true,
  templateUrl: './session-expiration-dialog.html',
  styleUrl: './session-expiration-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionExpirationDialog {

  private readonly authFacade = inject(AuthFacade);

  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>(
      'sessionDialog',
    );

  protected readonly isSigningIn = signal(false);

  protected readonly loginFailed = signal(false);

  private readonly reauthenticationRequired =
  signal(false);
  protected readonly loginInProgress = computed(
    () =>
      this.isSigningIn() ||
      this.authFacade.isAuthenticating(),
  );

private readonly shouldShowDialog = computed(() => {

  const status = this.authFacade.status();

  return status === 'SESSION_EXPIRED' ||
    (
      this.reauthenticationRequired() &&
      (
        status === 'AUTHENTICATING' ||
        status === 'ERROR'
      )
    );
});
constructor() {

  effect(() => {

    const status = this.authFacade.status();

    if (status === 'SESSION_EXPIRED') {
      this.reauthenticationRequired.set(true);
    }

    if (
      status === 'AUTHENTICATED' ||
      status === 'UNAUTHENTICATED' ||
      status === 'LOGGING_OUT'
    ) {
      this.reauthenticationRequired.set(false);
    }

    const shouldShow = this.shouldShowDialog();

    const element = this.dialog().nativeElement;

    if (shouldShow && !element.open) {

      element.showModal();

    } else if (!shouldShow && element.open) {

      element.close();

    }
  });
}
  protected preventDismiss(event: Event): void {
    event.preventDefault();
  }
  protected async signInAgain(): Promise<void> {

    const status = this.authFacade.status();

    if (
      this.isSigningIn() ||
      !this.shouldShowDialog() ||
      status === 'AUTHENTICATING'
    ) {
      return;
    }

    this.reauthenticationRequired.set(true);
    this.isSigningIn.set(true);
    this.loginFailed.set(false);

    try {

      await this.authFacade.login();

    } catch {

      this.loginFailed.set(true);

    } finally {

      this.isSigningIn.set(false);

    }
  }
}
