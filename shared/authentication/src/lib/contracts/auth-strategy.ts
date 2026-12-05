import { AuthState } from "./auth-state";
import { AuthProvider } from "./auth-user"

export interface AuthStrategy {
    readonly provider: AuthProvider;

    initialize(): Promise<AuthState>;

    login(): Promise<void>;

    logout(): Promise<void>;

    getAccessToken(): Promise<string | null>;

}