import {
    HttpContextToken,
  } from '@angular/common/http';

  export const AUTH_SESSION_GENERATION =
    new HttpContextToken<number | null>(
      () => null
    );
