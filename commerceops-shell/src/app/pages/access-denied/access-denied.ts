import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
  } from '@angular/core';

  import { Router, RouterLink } from '@angular/router';

  import {
    AuthFacade,
    AuthorizationService,
    PERMISSIONS,
  } from '@org/authentication';

  @Component({
    selector: 'co-access-denied',
    imports: [RouterLink],
    templateUrl: './access-denied.html',
    styleUrl: './access-denied.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
  })
  export class AccessDenied {

    private readonly authFacade = inject(AuthFacade);

    private readonly authorizationService =
      inject(AuthorizationService);

    private readonly router = inject(Router);

    readonly signingOut = signal(false);

    readonly logoutFailed = signal(false);

    readonly canViewDashboard = computed(() =>
      this.authorizationService.hasPermission(
        PERMISSIONS.DASHBOARD_VIEW
      )
    );

    readonly canViewProducts = computed(() =>
      this.authorizationService.hasPermission(
        PERMISSIONS.PRODUCT_VIEW
      )
    );

    async signOut(): Promise<void> {

      if (this.signingOut()) {
        return;
      }

      this.signingOut.set(true);
      this.logoutFailed.set(false);

      try {
        await this.authFacade.logout();

        if (!this.authFacade.isAuthenticated()) {
          await this.router.navigate(['/login'], {
            replaceUrl: true,
          });
        } else {
          this.logoutFailed.set(true);
        }

      } catch {
        this.logoutFailed.set(true);

      } finally {
        this.signingOut.set(false);
      }
    }
  }
