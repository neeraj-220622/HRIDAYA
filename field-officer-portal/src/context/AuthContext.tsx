import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { parseApiError, setApiToken, setUnauthorizedHandler } from '../services/api';
import { loginOfficer, verifyOfficerSession } from '../services/fieldOfficer.service';
import type { OfficerUser } from '../types/fieldOfficer';

const FO_SESSION_TOKEN_KEY = 'hridaya_fo_token';

function readStoredToken(): string | null {
  try {
    const raw = window.sessionStorage.getItem(FO_SESSION_TOKEN_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(FO_SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(FO_SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}

interface AuthContextValue {
  user: OfficerUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  clearError: () => void;
  refreshSession: () => Promise<OfficerUser | null>;
  updateAuthUser: (partial: Partial<OfficerUser>) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<OfficerUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(readStoredToken()));
  const [authError, setAuthError] = useState<string | null>(null);

  const logout = useCallback(() => {
    writeStoredToken(null);
    setApiToken(null);
    setUser(null);
    setAuthError(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      writeStoredToken(null);
      setApiToken(null);
      setUser(null);
      setAuthError('Your session has expired. Please log in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const initialToken = readStoredToken();
    if (!initialToken) {
      setIsLoading(false);
      return;
    }

    let active = true;
    setApiToken(initialToken);
    setIsLoading(true);
    verifyOfficerSession(initialToken)
      .then((verifiedUser) => {
        if (!active) return;
        if (verifiedUser.role !== 'VERIFICATION_OFFICER') {
          writeStoredToken(null);
          setApiToken(null);
          setUser(null);
          return;
        }
        setUser(verifiedUser);
      })
      .catch(() => {
        if (!active) return;
        writeStoredToken(null);
        setApiToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    setAuthError(null);

    try {
      const data = await loginOfficer(email, password);
      if (data.user.role !== 'VERIFICATION_OFFICER') {
        writeStoredToken(null);
        setApiToken(null);
        setUser(null);
        setAuthError(
          'Access restricted: only authorized Field Verification Officers can sign in here.'
        );
        return false;
      }
      writeStoredToken(data.token);
      setApiToken(data.token);
      setUser(data.user);
      return true;
    } catch (err) {
      writeStoredToken(null);
      setApiToken(null);
      setUser(null);
      setAuthError(parseApiError(err, 'Unable to sign in. Check your credentials.'));
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearError = useCallback(() => setAuthError(null), []);

  const refreshSession = useCallback(async (): Promise<OfficerUser | null> => {
    const token = readStoredToken();
    if (!token) return null;
    try {
      const verifiedUser = await verifyOfficerSession(token);
      if (verifiedUser.role !== 'VERIFICATION_OFFICER') {
        logout();
        return null;
      }
      setUser(verifiedUser);
      setAuthError(null);
      return verifiedUser;
    } catch (err) {
      setAuthError(parseApiError(err, 'Unable to verify active session.'));
      return null;
    }
  }, [logout]);

  const updateAuthUser = useCallback((partial: Partial<OfficerUser>) => {
    setUser((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      authError,
      login,
      logout,
      clearError,
      refreshSession,
      updateAuthUser,
    }),
    [
      authError,
      clearError,
      isLoading,
      login,
      logout,
      refreshSession,
      updateAuthUser,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
