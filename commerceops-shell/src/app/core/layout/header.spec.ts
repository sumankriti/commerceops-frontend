import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Header } from './header';
import { AuthFacade, AuthState } from '@org/authentication';
import { computed, signal } from '@angular/core';

describe('Header', () => {
  let component: Header;
  let fixture: ComponentFixture<Header>;
  const mockUser: AuthUser = {
    id: 'user-123',
    issuer: 'http://localhost:8080/realms/commerceops',
    username: 'commerce-viewer',
    displayName: 'Commerce Viewer',
    email: 'viewer@commerceops.com',
    provider: 'OIDC',
    roles: ['VIEWER'],
    permissions: ['products:read'],
  };

  const authState = signal<AuthState>({
    status: 'UNAUTHENTICATED',
  });

  const mockAuthFacade = {
    status: computed(() => authState().status),

    isAuthenticated: computed(() => authState().status === 'AUTHENTICATED'),

    isLoading: computed(() => {
      const status = authState().status;

      return (
        status === 'INITIALIZING' ||
        status === 'AUTHENTICATING' ||
        status === 'LOGGING_OUT'
      );
    }),

    currentUser: computed(() => {
      const state = authState();

      return state.status === 'AUTHENTICATED' ? state.user : null;
    }),

    roles: computed(() => {
      const state = authState();

      return state.status === 'AUTHENTICATED' ? state.user.roles : [];
    }),

    login: jest.fn().mockResolvedValue(undefined),
    logout: jest.fn().mockResolvedValue(undefined),
  };
  beforeEach(async () => {
    authState.set({
      status: 'UNAUTHENTICATED',
    });

    mockAuthFacade.login.mockReset().mockResolvedValue(undefined);

    mockAuthFacade.logout.mockReset().mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [Header],

      providers: [
        {
          provide: AuthFacade,
          useValue: mockAuthFacade,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Header);
    component = fixture.componentInstance;

    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // ADD THIS — Verify menu toggle output
  it('should emit menuToggle when triggered', () => {
    const emitSpy = jest.spyOn(component.menuToggle, 'emit');

    component.menuToggle.emit();

    expect(emitSpy).toHaveBeenCalledTimes(1);
  });

  // ADD THIS — Verify keyboard focus
  it('should focus the menu button', () => {
    const button = component.menuButton()?.nativeElement;

    expect(button).toBeDefined();

    component.focusMenuButton();

    expect(document.activeElement).toBe(button);
  });

  // ADD THIS — Verify valid theme selections
  it.each(['light', 'dark', 'system'] as const)(
    'should accept %s theme',
    (theme) => {
      const setThemeSpy = jest.spyOn(component.themeService, 'setTheme');

      component.changeTheme(theme);

      expect(setThemeSpy).toHaveBeenCalledWith(theme);
    },
  );

  // ADD THIS — Reject unsupported theme values
  it('should ignore invalid theme selections', () => {
    const setThemeSpy = jest.spyOn(component.themeService, 'setTheme');

    component.changeTheme('invalid');

    expect(setThemeSpy).not.toHaveBeenCalled();
  });

  // ADD THIS — Verify actual menu button interaction
  it('should emit menuToggle when menu button is clicked', () => {
    const emitSpy = jest.spyOn(component.menuToggle, 'emit');

    const menuButton = fixture.nativeElement.querySelector(
      '.header__menu',
    ) as HTMLButtonElement;

    expect(menuButton).not.toBeNull();

    menuButton.click();

    expect(emitSpy).toHaveBeenCalledTimes(1);
  });

  // ADD THIS — Verify theme selection from UI
  it('should switch to dark theme using the dropdown', () => {
    const setThemeSpy = jest.spyOn(component.themeService, 'setTheme');

    const select = fixture.nativeElement.querySelector(
      '#commerceops-theme',
    ) as HTMLSelectElement;

    expect(select).not.toBeNull();

    select.value = 'dark';

    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(setThemeSpy).toHaveBeenCalledWith('dark');
  });

  // ADD THIS — Verify accessible navigation controls
  it('should expose accessible menu and theme controls', () => {
    const compiled = fixture.nativeElement as HTMLElement;

    const menuButton = compiled.querySelector(
      '.header__menu',
    ) as HTMLButtonElement;

    const themeSelect = compiled.querySelector(
      '#commerceops-theme',
    ) as HTMLSelectElement;

    expect(menuButton.getAttribute('aria-label')).toBe('Toggle navigation');

    expect(menuButton.getAttribute('aria-controls')).toBe(
      'commerceops-sidebar',
    );

    expect(themeSelect.getAttribute('aria-label')).toBe(
      'Choose application theme',
    );
  });

  // ADD THIS — Verify expanded navigation state
  it('should expose the menu expanded state', () => {
    const menuButton = fixture.nativeElement.querySelector(
      '.header__menu',
    ) as HTMLButtonElement;

    expect(menuButton.getAttribute('aria-expanded')).toBe('false');

    fixture.componentRef.setInput('isMenuOpen', true);
    fixture.detectChanges();

    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
  });

  // Test 12 — Unauthenticated user
  it('should display login for an unauthenticated user', () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.header__auth-button--login')).not.toBeNull();

    expect(element.querySelector('.header__profile')).toBeNull();
  });

  // Test 13 — Login delegation
  it('should delegate login to AuthFacade', async () => {
    await component.login();

    expect(mockAuthFacade.login).toHaveBeenCalledTimes(1);
  });

  // Test 14 — Actual login button interaction
  it('should invoke login when login button is clicked', async () => {
    const element = fixture.nativeElement as HTMLElement;

    const button = element.querySelector<HTMLButtonElement>(
      '.header__auth-button--login',
    );

    expect(button).not.toBeNull();

    button?.click();

    await fixture.whenStable();

    expect(mockAuthFacade.login).toHaveBeenCalledTimes(1);
  });

  // Test 15 — Authenticated user
  it('should display authenticated user information', () => {
    authState.set({
      status: 'AUTHENTICATED',
      user: mockUser,
    });

    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;

    expect(
      element.querySelector('.header__user strong')?.textContent,
    ).toContain('Commerce Viewer');

    expect(element.querySelector('.header__user span')?.textContent).toContain(
      'VIEWER',
    );

    expect(element.querySelector('.header__auth-button--login')).toBeNull();
  });

  // Test 16 — Avatar initials
  it('should derive initials from the authenticated user', () => {
    authState.set({
      status: 'AUTHENTICATED',
      user: mockUser,
    });

    expect(component.userInitials()).toBe('CV');
  });

  // Test 17 — Username fallback
  it('should use username when display name is unavailable', () => {
    authState.set({
      status: 'AUTHENTICATED',
      user: {
        ...mockUser,
        displayName: '',
      },
    });

    expect(component.userDisplayName()).toBe('commerce-viewer');
  });

  // Test 18 — Multiple roles
  it('should display multiple assigned roles', () => {
    authState.set({
      status: 'AUTHENTICATED',
      user: {
        ...mockUser,
        roles: ['VIEWER', 'INVENTORY_MANAGER'],
      },
    });

    expect(component.userRoleLabel()).toBe('VIEWER, INVENTORY_MANAGER');
  });

  // Test 19 — No roles
  it('should handle a user without assigned roles', () => {
    authState.set({
      status: 'AUTHENTICATED',
      user: {
        ...mockUser,
        roles: [],
      },
    });

    expect(component.userRoleLabel()).toBe('No assigned roles');
  });

  // Test 20 — Logout delegation
  it('should delegate logout to AuthFacade', async () => {
    authState.set({
      status: 'AUTHENTICATED',
      user: mockUser,
    });

    await component.logout();

    expect(mockAuthFacade.logout).toHaveBeenCalledTimes(1);
  });

  // Test 21 — Actual logout button interaction
  it('should invoke logout when logout button is clicked', async () => {
    authState.set({
      status: 'AUTHENTICATED',
      user: mockUser,
    });

    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;

    const button = element.querySelector<HTMLButtonElement>(
      '.header__auth-button--logout',
    );

    expect(button).not.toBeNull();

    button?.click();

    await fixture.whenStable();

    expect(mockAuthFacade.logout).toHaveBeenCalledTimes(1);
  });

  // Tests 22–24 — Loading states
  it.each(['INITIALIZING', 'AUTHENTICATING', 'LOGGING_OUT'] as const)(
    'should disable login during %s',
    (status) => {
      authState.set({ status });

      fixture.detectChanges();

      const element = fixture.nativeElement as HTMLElement;

      const button = element.querySelector<HTMLButtonElement>(
        '.header__auth-button--login',
      );

      expect(button?.disabled).toBe(true);
    },
  );

  // Test 25 — Guard login command
  it('should not invoke login during authentication', async () => {
    authState.set({
      status: 'AUTHENTICATING',
    });

    await component.login();

    expect(mockAuthFacade.login).not.toHaveBeenCalled();
  });

  // Test 26 — Guard logout command
  it('should not invoke logout while logging out', async () => {
    authState.set({
      status: 'LOGGING_OUT',
    });

    await component.logout();

    expect(mockAuthFacade.logout).not.toHaveBeenCalled();
  });

  // Test 27 — Login error handling
  it('should handle login rejection gracefully', async () => {
    mockAuthFacade.login.mockRejectedValueOnce(new Error('Login failed'));

    await component.login();

    expect(component.authActionError()).toBe(
      'Unable to sign in. Please try again.',
    );
  });

  // Test 28 — Logout error handling
  it('should handle logout rejection gracefully', async () => {
    authState.set({
      status: 'AUTHENTICATED',
      user: mockUser,
    });

    mockAuthFacade.logout.mockRejectedValueOnce(new Error('Logout failed'));

    await component.logout();

    expect(component.authActionError()).toBe(
      'Sign-out could not be fully completed. Please try again.',
    );
  });

  // Test 29 — Clear previous error on retry
  it('should clear previous login error when retrying', async () => {
    mockAuthFacade.login.mockRejectedValueOnce(new Error('Login failed'));

    await component.login();

    expect(component.authActionError()).not.toBeNull();

    await component.login();

    expect(component.authActionError()).toBeNull();
  });

  // Test 30 — Reactive logout UI
  it('should remove user information after logout', () => {
    authState.set({
      status: 'AUTHENTICATED',
      user: mockUser,
    });

    fixture.detectChanges();

    authState.set({
      status: 'UNAUTHENTICATED',
    });

    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.header__profile')).toBeNull();

    expect(element.querySelector('.header__auth-button--login')).not.toBeNull();
  });
});
