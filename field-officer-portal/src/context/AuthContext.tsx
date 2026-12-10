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
import { loginOfficer } from '../services/fieldOfficer.service';
import type { OfficerUser } from '../types/fieldOfficer';

interface AuthContextValue {
  user: OfficerUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<OfficerUser | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const logout = useCallback(() => {
    setApiToken(null);
    setUser(null);
    setAuthError(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setApiToken(null);
      setUser(null);
      setAuthError('Your session has expired. Please log in again.');
    });
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    setAuthError(null);

    try {
      const data = await loginOfficer(email, password);
      if (data.user.role !== 'VERIFICATION_OFFICER') {
        setApiToken(null);
        setUser(null);
        setAuthError(
          'Access restricted: only authorized Field Verification Officers can sign in here.'
        );
        return false;
      }
      setApiToken(data.token);
      setUser(data.user);
      return true;
    } catch (err) {
      setAuthError(parseApiError(err, 'Unable to sign in. Check your credentials.'));
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      authError,
      login,
      logout,
      clearError,
    }),
    [authError, clearError, isLoading, login, logout, user]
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
