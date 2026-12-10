import { Observable } from "rxjs";
import { AuthState } from "./auth-state";
import { AuthProvider } from "./auth-user"
import { AuthLifecycleEvent } from "./auth-lifecycle-event";

export interface AuthStrategy {
    readonly provider: AuthProvider;

    readonly lifecycleEvents$: Observable<AuthLifecycleEvent>;

    initialize(): Promise<AuthState>;

    login(): Promise<void>;

    logout(): Promise<void>;

    getAccessToken(): Promise<string | null>;

    refreshAccessToken(): Promise<string | null>;

    /** Reports validated callback evidence for the strategy's current session. */
    hasValidatedCallback?(transactionState: string): boolean;

}
