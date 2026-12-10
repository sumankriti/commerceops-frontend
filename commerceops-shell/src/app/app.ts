import { Component, inject, OnInit } from '@angular/core';
import { RouterModule, RouterOutlet } from '@angular/router';
import { GlobalNotification } from './core/notifications/global-notification/global-notification';
import { SessionExpirationDialog } from './core/auth/session-expiration-dialog/session-expiration-dialog';
import { AuthNavigationCoordinator } from './core/auth/auth-navigation-coordinator/auth-navigation-coordinator';
// import { NxWelcome } from './nx-welcome';

@Component({
  imports: [
    RouterModule,
    RouterOutlet,
    GlobalNotification,
    SessionExpirationDialog,
  ],
  selector: 'co-root',
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  protected title = 'commerceops-shell';

  private readonly authNavigationCoordinator = inject(
    AuthNavigationCoordinator,
  );
  ngOnInit(): void {
    void this.authNavigationCoordinator.navigateAfterBootstrap();
  }
}
