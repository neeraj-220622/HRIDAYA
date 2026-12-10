import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  fetchMyInstitutionApplication,
  parseInstitutionServiceError,
} from './i-institution.service';
import type { InstitutionApplication } from './i-institution.types';

export interface UseInstitutionApplicationResult {
  application: InstitutionApplication | null;
  isLoading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  setApplication: (app: InstitutionApplication | null) => void;
}

export function useInstitutionApplication(): UseInstitutionApplicationResult {
  const { user, isAuthenticated, logout } = useAuth();
  const isInstitutionRep =
    isAuthenticated && user?.role === 'INSTITUTION_REPRESENTATIVE';

  const [application, setApplication] = useState<InstitutionApplication | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isInstitutionRep);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isInstitutionRep) {
      setIsLoading(false);
      setApplication(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const existing = await fetchMyInstitutionApplication();
      setApplication(existing);
    } catch (err: unknown) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to verify your institution application status.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setError(parsed.message);
    } finally {
      setIsLoading(false);
    }
  }, [isInstitutionRep, logout]);

  useEffect(() => {
    void load();
  }, [load]);

  return {
    application,
    isLoading,
    error,
    reload: load,
    setApplication,
  };
}
