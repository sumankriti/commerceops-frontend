
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';

import { ActivatedRoute } from '@angular/router';

import {
  AuthFacade,
  ReturnUrlStorageService,
} from '@org/authentication';

@Component({
  selector: 'co-login',
  standalone: true,
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly authFacade = inject(AuthFacade);

  private readonly route = inject(ActivatedRoute);

  private readonly returnUrlStorage =
    inject(ReturnUrlStorageService);

  private readonly signingIn = signal(false);

  protected readonly loginFailed = signal(false);

  protected readonly isAuthenticated =
    this.authFacade.isAuthenticated;

  protected readonly loginInProgress = computed(
    () =>
      this.signingIn() ||
      this.authFacade.isAuthenticating(),
  );

  protected readonly loginDisabled = computed(
    () =>
      this.loginInProgress() ||
      this.authFacade.isInitializing() ||
      this.authFacade.isLoggingOut() ||
      this.isAuthenticated(),
  );

  protected async signIn(): Promise<void> {
    if (this.loginDisabled()) {
      return;
    }

    this.signingIn.set(true);
    this.loginFailed.set(false);

    try {
      const returnUrl =
        this.route.snapshot.queryParamMap.get(
          'returnUrl',
        );

      if (returnUrl !== null) {
        this.returnUrlStorage.save(returnUrl);
      } else {
        this.returnUrlStorage.clear();
      }

      await this.authFacade.login();
    } catch {
      this.returnUrlStorage.clear();

      this.loginFailed.set(true);
    } finally {
      this.signingIn.set(false);
    }
  }
}
