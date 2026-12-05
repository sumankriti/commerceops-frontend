export class AuthLogoutError extends AggregateError {
    readonly code = 'AUTH_LOGOUT_FAILED' as const;
    constructor(
        readonly remoteError: unknown,
        readonly localError: unknown
    ){
        super(
            [remoteError,localError],
            'Remote logout and local cleanup failed'
        );

        this.name = 'AuthLogoutError';
    }

}