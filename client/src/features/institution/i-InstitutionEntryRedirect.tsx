import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../context/AuthContext';
import { InstitutionShell } from './i-InstitutionShell';
import { getInstitutionRouteForApplication } from './i-institution.routes';
import { useInstitutionApplication } from './i-useInstitutionApplication';

export function InstitutionEntryRedirect() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { application, isLoading, error, reload } = useInstitutionApplication();

  if (isLoading) {
    return (
      <InstitutionShell subtitle="Institution Portal">
        <div className="mx-auto max-w-xl py-10">
          <Card className="flex items-center justify-center py-12">
            <div role="status" className="flex items-center gap-3 text-sm text-[#8A6A5C]">
              <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
              <span>Loading your institution onboarding status...</span>
            </div>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (error) {
    return (
      <InstitutionShell subtitle="Institution Portal">
        <div className="mx-auto max-w-xl py-10">
          <Card className="space-y-5">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#A8382A]" aria-hidden="true" />
              <div>
                <h1 className="font-display text-2xl text-[#2B1A12]">
                  Unable to load institution status
                </h1>
                <p role="alert" className="mt-1.5 text-sm leading-relaxed text-[#8A6A5C]">
                  {error}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button icon={RefreshCw} iconPosition="left" onClick={() => void reload()}>
                Try Again
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  logout();
                  navigate('/login', { replace: true });
                }}
              >
                Sign Out
              </Button>
            </div>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  return <Navigate to={getInstitutionRouteForApplication(application)} replace />;
}
