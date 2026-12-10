import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { signal } from '@angular/core';
import { AuthFacade } from '@org/authentication';
import { AuthNavigationCoordinator } from './core/auth/auth-navigation-coordinator/auth-navigation-coordinator';

describe('App', () => {
  const mockAuthFacade = {
    status: signal('UNAUTHENTICATED'),

    isSessionExpired: signal(false),

    isAuthenticating: signal(false),

    login: jest.fn().mockResolvedValue(undefined),
  };
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        {
          provide: AuthFacade,
          useValue: mockAuthFacade,
        },
        {
          provide: AuthNavigationCoordinator,
          useValue: {
            initialize: jest.fn().mockResolvedValue(undefined),

            navigateAfterBootstrap: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compileComponents();
  });

  it('should create the root application', async () => {
    const fixture = TestBed.createComponent(App);

    await fixture.whenStable();

    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the router outlet', async () => {
    const fixture = TestBed.createComponent(App);

    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('router-outlet')).not.toBeNull();
  });
});
