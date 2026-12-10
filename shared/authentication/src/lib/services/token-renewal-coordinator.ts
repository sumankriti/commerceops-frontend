import { Injectable, inject } from '@angular/core';

import { AuthFacade } from '../facade/auth.facade';

interface PendingTokenRenewal {
  readonly generation: number;
  readonly promise: Promise<string | null>;
}

@Injectable({
  providedIn: 'root',
})
export class TokenRenewalCoordinator {

  private readonly authFacade = inject(AuthFacade);

  private pendingRenewal: PendingTokenRenewal | null = null;

  refreshAccessToken(): Promise<string | null> {

    const generation = this.authFacade.sessionGeneration;

    // 1. Reject unauthenticated requests
    if (!this.authFacade.isAuthenticated()) {
      return Promise.resolve(null);
    }

    // 2. Reuse an existing renewal for the same session
    if (this.pendingRenewal?.generation === generation) {
      return this.pendingRenewal.promise;
    }

    // 3. Create a new deferred renewal operation
    const promise = Promise.resolve()
      .then(() => {

        if (!this.isCurrentSession(generation)) {
          return null;
        }

        return this.authFacade.refreshAccessToken();

      })
      .then(token => {

        if (!this.isCurrentSession(generation)) {
          return null;
        }

        return token;

      })
      .catch((error: unknown) => {

        if (!this.isCurrentSession(generation)) {
          return null;
        }

        throw error;

      })
      .finally(() => {

        // 4. Release ownership only if this operation
        // still owns the pending renewal reference.
        if (this.pendingRenewal?.promise === promise) {
          this.pendingRenewal = null;
        }

      });

    // 5. Establish ownership before executing renewal
    this.pendingRenewal = {
      generation,
      promise,
    };

    return promise;

  }

  private isCurrentSession(generation: number): boolean {

    return (
      this.authFacade.sessionGeneration === generation &&
      this.authFacade.isAuthenticated()
    );

  }

}
