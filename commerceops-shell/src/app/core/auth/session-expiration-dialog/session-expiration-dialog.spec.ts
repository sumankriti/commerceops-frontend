import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { AuthFacade } from '@org/authentication';
import type { AuthStatus } from '@org/authentication';

import { SessionExpirationDialog } from './session-expiration-dialog';

describe('SessionExpirationDialog', () => {
  let component: SessionExpirationDialog;
  let fixture: ComponentFixture<SessionExpirationDialog>;

  const mockAuthFacade = {
    status: signal<AuthStatus>('UNAUTHENTICATED'),
    isSessionExpired: signal(false),
    isAuthenticating: signal(false),
    login: jest.fn(),
  };

  beforeEach(async () => {
    mockAuthFacade.status.set('UNAUTHENTICATED');
    mockAuthFacade.isSessionExpired.set(false);
    mockAuthFacade.isAuthenticating.set(false);

    mockAuthFacade.login
      .mockReset()
      .mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [SessionExpirationDialog],

      providers: [
        {
          provide: AuthFacade,
          useValue: mockAuthFacade,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(
      SessionExpirationDialog,
    );

    component = fixture.componentInstance;

    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
