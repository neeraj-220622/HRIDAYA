import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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

const SESSION_TOKEN_KEY = 'hridaya_auth_token';
const PENDING_GOOGLE_VERIFICATION_KEY = 'hridaya_pending_google_verification';

export interface PendingGoogleVerificationState {
  email: string;
  verificationToken?: string;
  role: AuthUser['role'];
}

function readPendingGoogleVerification(): PendingGoogleVerificationState | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_GOOGLE_VERIFICATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingGoogleVerificationState>;
    if (typeof parsed.email !== 'string' || !parsed.email) return null;
    return {
      email: parsed.email,
      verificationToken:
        typeof parsed.verificationToken === 'string'
          ? parsed.verificationToken
          : undefined,
      role: (parsed.role as AuthUser['role']) ?? 'DONOR',
    };
  } catch {
    return null;
  }
}

function writePendingGoogleVerification(
  pending: PendingGoogleVerificationState | null
): void {
  try {
    if (pending) {
      window.sessionStorage.setItem(
        PENDING_GOOGLE_VERIFICATION_KEY,
        JSON.stringify(pending)
      );
    } else {
      window.sessionStorage.removeItem(PENDING_GOOGLE_VERIFICATION_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}

function readStoredToken(): string | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore sessionStorage restrictions in private browsing/sandboxes
  }
}

export interface GoogleAuthOutcome {
  ok: boolean;
  user?: AuthUser;
  requiresEmailVerification?: boolean;
  verificationToken?: string;
  requiresRegistrationDetails?: boolean;
  code?: string;
  message?: string;
}

/**
 * Token Strategy:
 * Stores only the JWT in sessionStorage to survive tab refreshes cleanly while validating
 * the active user on restore via GET /api/auth/me. Passwords are never persisted.
 */
interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  authErrorCode: string | null;
  pendingRestaurantSignup: PendingRestaurantSignupAccount | null;
  pendingGoogleVerification: PendingGoogleVerificationState | null;
  setPendingRestaurantSignup: (account: PendingRestaurantSignupAccount | null) => void;
  clearPendingGoogleVerification: () => void;
  completeVerifiedSession: (verifiedUser: AuthUser, sessionToken: string) => void;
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
  const [token, setToken] = useState<string | null>(() => readStoredToken());
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(readStoredToken()));
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [pendingRestaurantSignup, setPendingRestaurantSignup] =
    useState<PendingRestaurantSignupAccount | null>(null);
  const [pendingGoogleVerification, setPendingGoogleVerification] =
    useState<PendingGoogleVerificationState | null>(() =>
      readPendingGoogleVerification()
    );

  useEffect(() => {
    const storedToken = readStoredToken();
    if (!storedToken) {
      return;
    }

    let cancelled = false;
    setApiAuthToken(storedToken);

    void getCurrentUser(storedToken)
      .then((currentUser) => {
        if (!cancelled) {
          setToken(storedToken);
          setUser(currentUser);
        }
      })
      .catch(() => {
        if (!cancelled) {
          writeStoredToken(null);
          setApiAuthToken(null);
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthErrorCode(null);
  }, []);

  const markRestaurantApplicationSubmitted = useCallback(
    (status: RestaurantApplicationStatus = 'SUBMITTED') => {
      setUser((prev) =>
        prev ? { ...prev, restaurantApplicationStatus: status } : prev
      );
    },
    []
  );

  const clearPendingGoogleVerification = useCallback(() => {
    writePendingGoogleVerification(null);
    setPendingGoogleVerification(null);
  }, []);

  const completeVerifiedSession = useCallback(
    (verifiedUser: AuthUser, sessionToken: string) => {
      writePendingGoogleVerification(null);
      setPendingGoogleVerification(null);
      writeStoredToken(sessionToken);
      setApiAuthToken(sessionToken);
      setToken(sessionToken);
      setUser(verifiedUser);
      setAuthError(null);
      setAuthErrorCode(null);
    },
    []
  );

  const logout = useCallback(() => {
    writeStoredToken(null);
    writePendingGoogleVerification(null);
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
    setAuthError(null);
    setAuthErrorCode(null);
    setPendingRestaurantSignup(null);
    setPendingGoogleVerification(null);
  }, []);

  const login = useCallback(async (payload: LoginRequest): Promise<AuthUser | null> => {
    setIsLoading(true);
    setAuthError(null);
    setAuthErrorCode(null);

    try {
      const data = await loginUser(payload);
      writeStoredToken(data.token);
      setApiAuthToken(data.token);
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } catch (error: unknown) {
      writeStoredToken(null);
      setApiAuthToken(null);
      setToken(null);
      setUser(null);
      const parsed = parseAuthServiceError(error, 'Unable to sign in.');
      setAuthError(parsed.message);
      setAuthErrorCode(parsed.code ?? null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loginWithGoogle = useCallback(
    async (payload: GoogleAuthRequest): Promise<GoogleAuthOutcome> => {
      setIsLoading(true);
      setAuthError(null);
      setAuthErrorCode(null);

      try {
        const data = await googleAuth(payload);
        if (data.requiresEmailVerification || !data.token) {
          writeStoredToken(null);
          setApiAuthToken(null);
          setToken(null);
          setUser(null);
          const pending: PendingGoogleVerificationState = {
            email: data.user.email,
            verificationToken: data.verificationToken,
            role: data.user.role,
          };
          writePendingGoogleVerification(pending);
          setPendingGoogleVerification(pending);
          return {
            ok: true,
            user: data.user,
            requiresEmailVerification: true,
            verificationToken: data.verificationToken,
          };
        }

        writePendingGoogleVerification(null);
        setPendingGoogleVerification(null);
        writeStoredToken(data.token);
        setApiAuthToken(data.token);
        setToken(data.token);
        setUser(data.user);
        return { ok: true, user: data.user, requiresEmailVerification: false };
      } catch (error: unknown) {
        writeStoredToken(null);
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
      setAuthErrorCode(null);

      try {
        // Registration does not issue a JWT; keep user unauthenticated until email verification & login.
        return await registerUser(payload);
      } catch (error: unknown) {
        const parsed = parseAuthServiceError(error, 'Unable to create account.');
        setAuthError(parsed.message);
        setAuthErrorCode(parsed.code ?? null);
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
        writeStoredToken(null);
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
      authErrorCode,
      pendingRestaurantSignup,
      pendingGoogleVerification,
      setPendingRestaurantSignup,
      clearPendingGoogleVerification,
      completeVerifiedSession,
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
      authErrorCode,
      clearAuthError,
      clearPendingGoogleVerification,
      completeVerifiedSession,
      isLoading,
      login,
      loginWithGoogle,
      logout,
      markRestaurantApplicationSubmitted,
      pendingGoogleVerification,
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
