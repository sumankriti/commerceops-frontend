
import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

import type {
  HttpErrorEvent,
} from '../contracts/http-error-event';

@Injectable({
  providedIn: 'root',
})
export class HttpErrorEventService {

  private readonly errorSubject =
    new Subject<HttpErrorEvent>();

  readonly errors$ =
    this.errorSubject.asObservable();

  publish(event: HttpErrorEvent): void {
    const safeEvent: HttpErrorEvent = Object.freeze({
      method: event.method,
      timestamp: event.timestamp,
      error: Object.freeze({
        category: event.error.category,
        status: event.error.status,
        message: event.error.message,
        potentiallyTransient:
          event.error.potentiallyTransient,
      }),
    });

    this.errorSubject.next(safeEvent);
  }
}
