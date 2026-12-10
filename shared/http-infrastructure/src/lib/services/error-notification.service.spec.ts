
import { TestBed } from '@angular/core/testing';

import {
  ErrorNotificationService,
} from './error-notification.service';

import {
  HttpErrorEventService,
} from './http-error-event.service';

import {
  ERROR_NOTIFICATION_CONFIG,
} from '../tokens/error-notification-config.token';

import type {
  HttpErrorEvent,
} from '../contracts/http-error-event';

import type {
  ApplicationErrorCategory,
} from '../contracts/application-error';

describe('ErrorNotificationService', () => {

  let service: ErrorNotificationService;
  let eventService: HttpErrorEventService;
  let now: number;

  function createEvent(
    category: ApplicationErrorCategory =
      'SERVER_ERROR'
  ): HttpErrorEvent {
    return {
      method: 'GET',
      timestamp: now,
      error: {
        category,
        status: category === 'NETWORK' ? 0 : 500,
        message: 'Request failed',
        potentiallyTransient: true,
      },
    };
  }

  function configure(windowMs = 5000): void {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ERROR_NOTIFICATION_CONFIG,
          useValue: {
            deduplicationWindowMs: windowMs,
          },
        },
      ],
    });

    eventService =
      TestBed.inject(HttpErrorEventService);

    service =
      TestBed.inject(ErrorNotificationService);
  }

  beforeEach(() => {
    now = 10000;

    jest.spyOn(Date, 'now')
      .mockImplementation(() => now);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('1: should create the service', () => {
    configure();
    expect(service).toBeTruthy();
  });

  it('2: should immediately notify first error', () => {
    configure();

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    const event = createEvent();

    eventService.publish(event);

    expect(listener).toHaveBeenCalledWith(event);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('3: should suppress duplicate errors', () => {
    configure();

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    eventService.publish(createEvent());

    now += 1000;

    eventService.publish(createEvent());

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('4: should notify at window boundary', () => {
    configure();

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    eventService.publish(createEvent());

    now += 5000;

    eventService.publish(createEvent());

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('5: should suppress before window boundary', () => {
    configure();

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    eventService.publish(createEvent());

    now += 4999;

    eventService.publish(createEvent());

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('6: should handle different categories independently', () => {
    configure();

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    eventService.publish(createEvent('NETWORK'));

    eventService.publish(
      createEvent('SERVER_ERROR')
    );

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('7: should ignore non-notifiable categories', () => {
    configure();

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    eventService.publish(
      createEvent('UNAUTHENTICATED')
    );

    eventService.publish(
      createEvent('VALIDATION')
    );

    eventService.publish(
      createEvent('CONFLICT')
    );

    expect(listener).not.toHaveBeenCalled();
  });

  it('8: should preserve all original error events', () => {
    configure();

    const rawListener = jest.fn();
    const notificationListener = jest.fn();

    eventService.errors$.subscribe(rawListener);

    service.notifications$
      .subscribe(notificationListener);

    for (let index = 0; index < 100; index++) {
      eventService.publish(createEvent());
    }

    expect(rawListener)
      .toHaveBeenCalledTimes(100);

    expect(notificationListener)
      .toHaveBeenCalledTimes(1);
  });

  it('9: should support custom window', () => {
    configure(2000);

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    eventService.publish(createEvent());

    now += 2000;

    eventService.publish(createEvent());

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('10: should support disabled deduplication', () => {
    configure(0);

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    eventService.publish(createEvent());
    eventService.publish(createEvent());

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it.each([
    -1,
    NaN,
    Infinity,
  ])(
    'should use default window for invalid config %p',
    windowMs => {

      configure(windowMs);

      const listener = jest.fn();

      service.notifications$.subscribe(listener);

      eventService.publish(createEvent());

      now += 1000;

      eventService.publish(createEvent());

      expect(listener).toHaveBeenCalledTimes(1);

      now += 4000;

      eventService.publish(createEvent());

      expect(listener).toHaveBeenCalledTimes(2);
    }
  );

  it('14: should not replay previous notifications', () => {
    configure();

    eventService.publish(createEvent());

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    expect(listener).not.toHaveBeenCalled();
  });

  it('15: should not extend window for suppressed errors', () => {
    configure();

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    eventService.publish(createEvent());

    now += 4000;

    eventService.publish(createEvent());

    now += 1000;

    eventService.publish(createEvent());

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('16: should handle backward clock changes', () => {
    configure();

    const listener = jest.fn();

    service.notifications$.subscribe(listener);

    eventService.publish(createEvent());

    now -= 1000;

    eventService.publish(createEvent());

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('17: should respect unsubscription', () => {
    configure();

    const listener = jest.fn();

    const subscription =
      service.notifications$.subscribe(listener);

    subscription.unsubscribe();

    eventService.publish(createEvent());

    expect(listener).not.toHaveBeenCalled();
  });

  it('18: should prevent synchronous duplicate reentry', () => {
    configure();

    const listener = jest.fn();

    service.notifications$.subscribe(() => {
      listener();

      if (listener.mock.calls.length === 1) {
        eventService.publish(createEvent());
      }
    });

    eventService.publish(createEvent());

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('19: should clean up when injector is destroyed', () => {
    configure();

    const listener = jest.fn();
    const complete = jest.fn();

    service.notifications$.subscribe({
      next: listener,
      complete,
    });

    TestBed.resetTestingModule();

    eventService.publish(createEvent());

    expect(listener).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalledTimes(1);
  });

});
