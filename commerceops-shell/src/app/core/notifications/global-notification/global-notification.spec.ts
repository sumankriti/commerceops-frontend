
import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';

import { Subject } from 'rxjs';

import {
  ErrorNotificationService,
  type HttpErrorEvent,
} from '@org/http-infrastructure';

import {
  GlobalNotification,
} from './global-notification';

describe('GlobalNotification', () => {

  let fixture: ComponentFixture<GlobalNotification>;

  let notifications: Subject<HttpErrorEvent>;

  function createEvent(
    message = 'Service unavailable'
  ): HttpErrorEvent {
    return {
      method: 'GET',
      timestamp: Date.now(),
      error: {
        category: 'SERVICE_UNAVAILABLE',
        status: 503,
        message,
        potentiallyTransient: true,
      },
    };
  }

  function emit(
    message = 'Service unavailable'
  ): void {
    notifications.next(createEvent(message));
    fixture.detectChanges();
  }

  function visibleNotification(): HTMLElement | null {
    return fixture.nativeElement.querySelector(
      '.notification'
    );
  }

  beforeEach(async () => {

    jest.useFakeTimers();

    notifications =
      new Subject<HttpErrorEvent>();

    await TestBed.configureTestingModule({
      imports: [GlobalNotification],
      providers: [
        {
          provide: ErrorNotificationService,
          useValue: {
            notifications$:
              notifications.asObservable(),
          },
        },
      ],
    }).compileComponents();

    fixture =
      TestBed.createComponent(GlobalNotification);

    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    notifications?.complete();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('1: should create the component', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('2: should initially hide notifications', () => {
    expect(visibleNotification()).toBeNull();
  });

  it('3: should display an incoming notification', () => {
    emit();

    expect(visibleNotification())
      .not.toBeNull();
  });

  it('4: should display the safe error message', () => {
    emit('Unable to connect to the service.');

    expect(visibleNotification()?.textContent)
      .toContain('Unable to connect to the service.');
  });

  it('5: should dismiss automatically after 5 seconds', () => {
    emit();

    jest.advanceTimersByTime(5000);
    fixture.detectChanges();

    expect(visibleNotification()).toBeNull();
  });

  it('6: should remain visible before timeout', () => {
    emit();

    jest.advanceTimersByTime(4999);
    fixture.detectChanges();

    expect(visibleNotification())
      .not.toBeNull();
  });

  it('7: should support manual dismissal', () => {
    emit();

    const button: HTMLButtonElement =
      fixture.nativeElement.querySelector(
        '.notification__close'
      );

    button.click();
    fixture.detectChanges();

    expect(visibleNotification()).toBeNull();
  });

  it('8: should replace an existing notification', () => {
    emit('First error');
    emit('Second error');

    expect(visibleNotification()?.textContent)
      .toContain('Second error');

    expect(visibleNotification()?.textContent)
      .not.toContain('First error');
  });

  it('9: should reset timer for new notification', () => {
    emit('First error');

    jest.advanceTimersByTime(4000);

    emit('Second error');

    jest.advanceTimersByTime(1000);
    fixture.detectChanges();

    expect(visibleNotification()?.textContent)
      .toContain('Second error');

    jest.advanceTimersByTime(4000);
    fixture.detectChanges();

    expect(visibleNotification()).toBeNull();
  });

  it('10: should cancel timer on manual dismissal', () => {
    emit();

    const button: HTMLButtonElement =
      fixture.nativeElement.querySelector(
        '.notification__close'
      );

    button.click();

    jest.advanceTimersByTime(5000);
    fixture.detectChanges();

    expect(visibleNotification()).toBeNull();
  });

  it('11: should display new error after dismissal', () => {
    emit('First error');

    jest.advanceTimersByTime(5000);
    fixture.detectChanges();

    emit('Second error');

    expect(visibleNotification()?.textContent)
      .toContain('Second error');
  });

  it('12: should render error message as text', () => {
    emit('<img src=x onerror=alert(1)>');

    expect(
      fixture.nativeElement.querySelector('img')
    ).toBeNull();

    expect(visibleNotification()?.textContent)
      .toContain('<img src=x onerror=alert(1)>');
  });

  it('13: should provide accessible live region', () => {
    const region: HTMLElement =
      fixture.nativeElement.querySelector(
        '.notification-region'
      );

    expect(region.getAttribute('aria-live'))
      .toBe('polite');

    expect(region.getAttribute('aria-atomic'))
      .toBe('true');
  });

  it('14: should provide accessible dismiss button', () => {
    emit();

    const button: HTMLButtonElement =
      fixture.nativeElement.querySelector(
        '.notification__close'
      );

    expect(button.getAttribute('aria-label'))
      .toBe('Dismiss notification');
  });

  it('15: should unsubscribe when destroyed', () => {
    fixture.destroy();

    expect(notifications.observed).toBe(false);
  });

  it('16: should cancel timer when destroyed', () => {
    emit();

    const clearTimeoutSpy =
      jest.spyOn(globalThis, 'clearTimeout');

    try {
      fixture.destroy();

      expect(clearTimeoutSpy)
        .toHaveBeenCalled();
    } finally {
      clearTimeoutSpy.mockRestore();
    }
  });

});
