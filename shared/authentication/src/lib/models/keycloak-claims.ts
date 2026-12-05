// ADD THIS

export interface KeycloakClaims {

    readonly sub: string;

    readonly iss: string;

    readonly preferred_username?: string;

    readonly name?: string;

    readonly email?: string;

    readonly realm_access?: {
      readonly roles?: readonly string[];
    };

    readonly resource_access?: Readonly<
      Record<
        string,
        {
          readonly roles?: readonly string[];
        }
      >
    >;

  }