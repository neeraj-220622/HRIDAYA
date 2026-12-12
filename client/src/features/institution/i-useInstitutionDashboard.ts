import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAutoSync } from '../../hooks/useAutoSync';
import {
  fetchInstitutionDashboard,
  fetchMyInstitutionApplication,
  parseInstitutionServiceError,
} from './i-institution.service';
import { getInstitutionRouteForApplication } from './i-institution.routes';
import type { InstitutionDashboardData } from './i-institution.types';

export interface UseInstitutionDashboardResult {
  dashboard: InstitutionDashboardData | null;
  redirectPath: string | null;
  isLoading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

export function useInstitutionDashboard(): UseInstitutionDashboardResult {
  const { user, isAuthenticated, logout } = useAuth();
  const isInstitutionRep =
    isAuthenticated && user?.role === 'INSTITUTION_REPRESENTATIVE';

  const [dashboard, setDashboard] = useState<InstitutionDashboardData | null>(null);
  const [redirectPath, setRedirectPath] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isInstitutionRep);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!isInstitutionRep) {
      setIsLoading(false);
      setDashboard(null);
      return;
    }

    if (!silent) {
      setIsLoading(true);
    }
    setError(null);
    setRedirectPath(null);

    try {
      const data = await fetchInstitutionDashboard();
      setDashboard(data);
    } catch (err: unknown) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to load your institution operational dashboard.'
      );

      if (parsed.status === 401) {
        logout();
        return;
      }

      if (parsed.status === 403) {
        try {
          const currentApp = await fetchMyInstitutionApplication();
          setRedirectPath(getInstitutionRouteForApplication(currentApp));
          return;
        } catch {
          setRedirectPath(getInstitutionRouteForApplication(null));
          return;
        }
      }

      setError(parsed.message);
    } finally {
      setIsLoading(false);
    }
  }, [isInstitutionRep, logout]);

  useEffect(() => {
    void load();
  }, [load]);

  useAutoSync(() => load(true), { enabled: isInstitutionRep });

  return {
    dashboard,
    redirectPath,
    isLoading,
    error,
    reload: load,
  };
}
