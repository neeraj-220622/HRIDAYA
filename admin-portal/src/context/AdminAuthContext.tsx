import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AdminUser } from '../types/admin';
import { registerUnauthorizedHandler, setAdminApiToken } from '../services/api';
import {
  loginAdminAccount,
  parseAdminApiError,
  verifyAdminSession,
} from '../services/auth.service';

const ADMIN_SESSION_TOKEN_KEY = 'hridaya_admin_token';

function readStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(ADMIN_SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(value: string | null): void {
  try {
    if (value) {
      window.sessionStorage.setItem(ADMIN_SESSION_TOKEN_KEY, value);
    } else {
      window.sessionStorage.removeItem(ADMIN_SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}

interface AdminAuthContextValue {
  user: AdminUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  refreshSession: () => Promise<AdminUser | null>;
  clearAuthError: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue | undefined>(
  undefined
);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    const existing = readStoredToken();
    if (existing) {
      setAdminApiToken(existing);
    }
    return existing;
  });
  const [user, setUser] = useState<AdminUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(readStoredToken()));
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const logout = useCallback(() => {
    writeStoredToken(null);
    setAdminApiToken(null);
    setToken(null);
    setUser(null);
    setAuthError(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      writeStoredToken(null);
      setAdminApiToken(null);
      setToken(null);
      setUser(null);
      setAuthError('Your Admin session expired or was revoked. Please sign in again.');
    });
    return () => registerUnauthorizedHandler(null);
  }, []);

  // Re-verify persisted sessionStorage token against /api/auth/me on initial mount/refresh
  useEffect(() => {
    const initialToken = readStoredToken();
    if (!initialToken) {
      setIsLoading(false);
      return;
    }

    let active = true;
    setAdminApiToken(initialToken);
    setIsLoading(true);
    verifyAdminSession(initialToken)
      .then((verifiedUser) => {
        if (!active) return;
        setUser(verifiedUser);
        setToken(initialToken);
      })
      .catch(() => {
        if (!active) return;
        writeStoredToken(null);
        setAdminApiToken(null);
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setIsLoading(true);
      setAuthError(null);
      try {
        const result = await loginAdminAccount({ email, password });
        writeStoredToken(result.token);
        setAdminApiToken(result.token);
        setToken(result.token);
        setUser(result.user);
        return true;
      } catch (error: unknown) {
        writeStoredToken(null);
        setAdminApiToken(null);
        setToken(null);
        setUser(null);
        setAuthError(parseAdminApiError(error, 'Unable to sign in.').message);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const refreshSession = useCallback(async (): Promise<AdminUser | null> => {
    if (!token) {
      logout();
      return null;
    }

    setIsLoading(true);
    setAuthError(null);
    try {
      const current = await verifyAdminSession(token);
      setUser(current);
      return current;
    } catch (error: unknown) {
      const parsed = parseAdminApiError(error, 'Session verification failed.');
      if (parsed.status === 401 || parsed.message.includes('Session rejected')) {
        writeStoredToken(null);
        setAdminApiToken(null);
        setToken(null);
        setUser(null);
      }
      setAuthError(parsed.message);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [logout, token]);

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      isLoading,
      authError,
      login,
      logout,
      refreshSession,
      clearAuthError,
    }),
    [
      authError,
      clearAuthError,
      isLoading,
      login,
      logout,
      refreshSession,
      token,
      user,
    ]
  );

  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used within AdminAuthProvider.');
  }
  return ctx;
}
