import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getCurrentUser,
  googleAuth,
  loginUser,
  parseAuthServiceError,
  registerUser,
  setApiAuthToken,
  type RegisterResult,
} from '../services/auth.service';
import type {
  AuthUser,
  GoogleAuthRequest,
  LoginRequest,
  PendingRestaurantSignupAccount,
  RegisterRequest,
  RestaurantApplicationStatus,
} from '../types/auth';

export interface GoogleAuthOutcome {
  ok: boolean;
  user?: AuthUser;
  requiresRegistrationDetails?: boolean;
  code?: string;
  message?: string;
}

/**
 * Day 3 Token Strategy (approved by Developer 3):
 * Tokens and authenticated user state are stored strictly in React memory only.
 * Browser refresh loses the in-memory session by design until persistence is approved.
 * No localStorage, sessionStorage, or client-side cookies are used.
 * Passwords are never persisted in browser storage or context state.
 */
interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  pendingRestaurantSignup: PendingRestaurantSignupAccount | null;
  setPendingRestaurantSignup: (account: PendingRestaurantSignupAccount | null) => void;
  markRestaurantApplicationSubmitted: (status?: RestaurantApplicationStatus) => void;
  login: (payload: LoginRequest) => Promise<AuthUser | null>;
  loginWithGoogle: (payload: GoogleAuthRequest) => Promise<GoogleAuthOutcome>;
  register: (payload: RegisterRequest) => Promise<RegisterResult | null>;
  logout: () => void;
  refreshCurrentUser: () => Promise<AuthUser | null>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingRestaurantSignup, setPendingRestaurantSignup] =
    useState<PendingRestaurantSignupAccount | null>(null);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const markRestaurantApplicationSubmitted = useCallback(
    (status: RestaurantApplicationStatus = 'SUBMITTED') => {
      setUser((prev) =>
        prev ? { ...prev, restaurantApplicationStatus: status } : prev
      );
    },
    []
  );

  const logout = useCallback(() => {
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
    setAuthError(null);
    setPendingRestaurantSignup(null);
  }, []);

  const login = useCallback(async (payload: LoginRequest): Promise<AuthUser | null> => {
    setIsLoading(true);
    setAuthError(null);

    try {
      const data = await loginUser(payload);
      setApiAuthToken(data.token);
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } catch (error: unknown) {
      setApiAuthToken(null);
      setToken(null);
      setUser(null);
      const parsed = parseAuthServiceError(error, 'Unable to sign in.');
      setAuthError(parsed.message);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loginWithGoogle = useCallback(
    async (payload: GoogleAuthRequest): Promise<GoogleAuthOutcome> => {
      setIsLoading(true);
      setAuthError(null);

      try {
        const data = await googleAuth(payload);
        setApiAuthToken(data.token);
        setToken(data.token);
        setUser(data.user);
        return { ok: true, user: data.user };
      } catch (error: unknown) {
        setApiAuthToken(null);
        setToken(null);
        setUser(null);
        const parsed = parseAuthServiceError(
          error,
          'Unable to sign in with Google.'
        );

        if (parsed.code === 'REGISTRATION_DETAILS_REQUIRED') {
          setAuthError(null);
          return {
            ok: false,
            requiresRegistrationDetails: true,
            code: parsed.code,
            message: parsed.message,
          };
        }

        setAuthError(parsed.message);
        return {
          ok: false,
          code: parsed.code,
          message: parsed.message,
        };
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const register = useCallback(
    async (payload: RegisterRequest): Promise<RegisterResult | null> => {
      setIsLoading(true);
      setAuthError(null);

      try {
        // Registration does not issue a JWT; keep user unauthenticated until login.
        return await registerUser(payload);
      } catch (error: unknown) {
        const parsed = parseAuthServiceError(error, 'Unable to create account.');
        setAuthError(parsed.message);
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const refreshCurrentUser = useCallback(async (): Promise<AuthUser | null> => {
    if (!token) {
      logout();
      return null;
    }

    setIsLoading(true);
    setAuthError(null);

    try {
      const currentUser = await getCurrentUser(token);
      setUser(currentUser);
      return currentUser;
    } catch (error: unknown) {
      const parsed = parseAuthServiceError(error, 'Session is no longer valid.');
      // HTTP 401 clears invalid/expired session; HTTP 403 preserves session and surfaces permission error.
      if (parsed.status === 401) {
        setApiAuthToken(null);
        setToken(null);
        setUser(null);
      }
      setAuthError(parsed.message);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [logout, token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      isLoading,
      authError,
      pendingRestaurantSignup,
      setPendingRestaurantSignup,
      markRestaurantApplicationSubmitted,
      login,
      loginWithGoogle,
      register,
      logout,
      refreshCurrentUser,
      clearAuthError,
    }),
    [
      authError,
      clearAuthError,
      isLoading,
      login,
      loginWithGoogle,
      logout,
      markRestaurantApplicationSubmitted,
      pendingRestaurantSignup,
      refreshCurrentUser,
      register,
      token,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
