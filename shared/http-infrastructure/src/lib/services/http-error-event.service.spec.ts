
import { HttpErrorEventService }
  from './http-error-event.service';

import type { HttpErrorEvent }
  from '../contracts/http-error-event';

describe('HttpErrorEventService', () => {

  let service: HttpErrorEventService;

  const event: HttpErrorEvent = {
    method: 'GET',
    timestamp: 1000,
    error: {
      category: 'FORBIDDEN',
      status: 403,
      message: 'Access denied',
      potentiallyTransient: false,
    },
  };

  beforeEach(() => {
    service = new HttpErrorEventService();
  });

  it('1: should create the service', () => {
    expect(service).toBeTruthy();
  });

  it('2: should publish an error event', () => {
    const listener = jest.fn();

    service.errors$.subscribe(listener);
    service.publish(event);

    expect(listener).toHaveBeenCalledWith(event);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('3: should notify multiple subscribers', () => {
    const first = jest.fn();
    const second = jest.fn();

    service.errors$.subscribe(first);
    service.errors$.subscribe(second);

    service.publish(event);

    expect(first).toHaveBeenCalledWith(event);
    expect(second).toHaveBeenCalledWith(event);
  });

  it('4: should not replay previous errors', () => {
    service.publish(event);

    const listener = jest.fn();
    service.errors$.subscribe(listener);

    expect(listener).not.toHaveBeenCalled();
  });

  it('5: should not emit an initial value', () => {
    const listener = jest.fn();

    service.errors$.subscribe(listener);

    expect(listener).not.toHaveBeenCalled();
  });

  it('6: should respect unsubscription', () => {
    const listener = jest.fn();

    const subscription =
      service.errors$.subscribe(listener);

    subscription.unsubscribe();
    service.publish(event);

    expect(listener).not.toHaveBeenCalled();
  });

  it('7: should publish repeated events', () => {
    const listener = jest.fn();

    service.errors$.subscribe(listener);

    service.publish(event);
    service.publish(event);

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('8: should preserve event order', () => {
    const events: HttpErrorEvent[] = [];

    service.errors$.subscribe(value =>
      events.push(value)
    );

    service.publish(event);

    service.publish({
      ...event,
      timestamp: 2000,
    });

    expect(events.map(value => value.timestamp))
      .toEqual([1000, 2000]);
  });

  it('9: should freeze the published event', () => {
    const listener = jest.fn();

    service.errors$.subscribe(listener);
    service.publish(event);

    expect(
      Object.isFrozen(listener.mock.calls[0][0])
    ).toBe(true);
  });

  it('10: should freeze the nested error', () => {
    const listener = jest.fn();

    service.errors$.subscribe(listener);
    service.publish(event);

    expect(
      Object.isFrozen(
        listener.mock.calls[0][0].error
      )
    ).toBe(true);
  });

  it('11: should not mutate the input event', () => {
    const listener = jest.fn();

    service.errors$.subscribe(listener);
    service.publish(event);

    const published = listener.mock.calls[0][0];

    expect(published).not.toBe(event);
    expect(published.error).not.toBe(event.error);

    expect(Object.isFrozen(event)).toBe(false);
    expect(Object.isFrozen(event.error)).toBe(false);
  });

  it('12: should exclude unexpected properties', () => {
    const listener = jest.fn();

    service.errors$.subscribe(listener);

    const unsafeEvent = {
      ...event,
      authorization: 'Bearer secret-token',
      error: {
        ...event.error,
        stack: 'Sensitive stack trace',
      },
    };

    service.publish(unsafeEvent);

    const published = JSON.stringify(
      listener.mock.calls[0][0]
    );

    expect(published)
      .not.toContain('secret-token');

    expect(published)
      .not.toContain('Sensitive stack trace');
  });

});
