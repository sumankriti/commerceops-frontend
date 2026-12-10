import {
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  ElementRef,
  viewChild,
} from '@angular/core';

import { ThemeService } from '../services/theme';

// ADD THIS
import { AuthFacade } from '@org/authentication';

@Component({
  selector: 'co-header',
  imports: [],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  // KEEP EXISTING
  readonly menuToggle = output<void>();
  readonly isMenuOpen = input(false);

  readonly menuButton =
    viewChild<ElementRef<HTMLButtonElement>>('menuButton');

  readonly themeService = inject(ThemeService);

  // ADD THIS — Authentication facade
  private readonly authFacade = inject(AuthFacade);

  // ADD THIS — Reactive authentication selectors
  readonly authStatus = this.authFacade.status;
  readonly isAuthenticated = this.authFacade.isAuthenticated;
  readonly isAuthLoading = this.authFacade.isLoading;
  readonly currentUser = this.authFacade.currentUser;
  readonly roles = this.authFacade.roles;

  // ADD THIS — Local presentation error
  private readonly _authActionError = signal<string | null>(null);

  readonly authActionError =
    this._authActionError.asReadonly();

  // ADD THIS — Derived display name
  readonly userDisplayName = computed(() => {
    const user = this.currentUser();

    return user?.displayName?.trim()
      || user?.username
      || '';
  });

  // ADD THIS — Derived avatar initials
  readonly userInitials = computed(() => {
    const name = this.userDisplayName().trim();

    if (!name) {
      return '?';
    }

    const parts = name.split(/\s+/);

    if (parts.length === 1) {
      return name.slice(0, 2).toUpperCase();
    }

    return parts
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase();
  });

  // ADD THIS — Derived role label
  readonly userRoleLabel = computed(() => {
    const roles = this.roles();

    return roles.length > 0
      ? roles.join(', ')
      : 'No assigned roles';
  });

  // ADD THIS — Login command
  async login(): Promise<void> {
    if (this.isAuthLoading()) {
      return;
    }

    this._authActionError.set(null);

    try {
      await this.authFacade.login();
    } catch {
      this._authActionError.set(
        'Unable to sign in. Please try again.'
      );
    }
  }

  // ADD THIS — Logout command
  async logout(): Promise<void> {
    if (this.isAuthLoading()) {
      return;
    }

    this._authActionError.set(null);

    try {
      await this.authFacade.logout();
    } catch {
      this._authActionError.set(
        'Sign-out could not be fully completed. Please try again.'
      );
    }
  }

  // KEEP EXISTING
  focusMenuButton(): void {
    this.menuButton()?.nativeElement.focus();
  }

  // KEEP EXISTING
  changeTheme(value: string): void {
    if (
      value === 'light' ||
      value === 'dark' ||
      value === 'system'
    ) {
      this.themeService.setTheme(value);
    }
  }
}
