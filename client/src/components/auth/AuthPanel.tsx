import { useEffect, useRef } from 'react';
import { ArrowRight, CheckCircle2, LogOut, RefreshCw, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../common/Button';
import { LoginForm } from './LoginForm';
import { RegisterForm } from './RegisterForm';

export type AuthMode = 'register' | 'login';

export const AUTH_LEFT_COPY: Record<
  AuthMode,
  { eyebrow: string; heading: string; supporting: string; footerLine: string }
> = {
  register: {
    eyebrow: 'Join HRIDAYA',
    heading: 'Be part of something meaningful.',
    supporting:
      "Your little contribution can help meet someone's genuine needs. Join HRIDAYA and become part of a community that turns care into action.",
    footerLine: 'A little from you can mean a lot.',
  },
  login: {
    eyebrow: 'Member Sign In',
    heading: 'Welcome back.',
    supporting:
      'Reconnect with the needs you care about and continue your journey with HRIDAYA.',
    footerLine: 'Your kindness continues here.',
  },
};

export interface AuthPanelProps {
  mode: AuthMode;
  onModeChange: (nextMode: AuthMode) => void;
  onClose?: () => void;
  isTransitioning?: boolean;
  className?: string;
}

export function AuthPanel({
  mode,
  onModeChange,
  onClose,
  isTransitioning = false,
  className = '',
}: AuthPanelProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    isAuthenticated,
    isLoading,
    authError,
    logout,
    refreshCurrentUser,
    clearAuthError,
  } = useAuth();
  const wasAuthenticatedRef = useRef(isAuthenticated);

  useEffect(() => {
    const justSignedIn = !wasAuthenticatedRef.current && isAuthenticated;
    wasAuthenticatedRef.current = isAuthenticated;

    if (!justSignedIn || user?.role !== 'DONOR') {
      return;
    }

    const fromPath = (
      location.state as { from?: { pathname?: string } } | null
    )?.from?.pathname;
    if (!fromPath || fromPath === '/login' || fromPath === '/register') {
      navigate('/donor/onboarding', { replace: true });
    }
  }, [isAuthenticated, location.state, navigate, user]);

  const handleTabSelect = (nextMode: AuthMode) => {
    if (isTransitioning || nextMode === mode) {
      return;
    }
    clearAuthError();
    onModeChange(nextMode);
  };

  return (
    <div
      className={`hridaya-card-shadow-only rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_8px_28px_rgba(80,40,20,0.10)] sm:p-8 ${className}`.trim()}
    >
      {isAuthenticated && user ? (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-2xl text-[#2B1A12]">Signed in</h2>
                <p className="text-xs text-[#8A6A5C]">
                  Active HRIDAYA session (in-memory)
                </p>
              </div>
            </div>

            {onClose && (
              <button
                type="button"
                disabled={isTransitioning}
                onClick={onClose}
                aria-label="Return to HRIDAYA hero card"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <dl className="space-y-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[#8A6A5C]">Name</dt>
              <dd className="font-semibold text-[#2B1A12]">{user.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#8A6A5C]">Email</dt>
              <dd className="font-medium text-[#2B1A12] break-all">{user.email}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#8A6A5C]">Role</dt>
              <dd className="font-semibold text-[#B85F38]">{user.role}</dd>
            </div>
          </dl>

          {authError && (
            <p role="alert" className="text-xs font-medium text-[#A8382A]">
              {authError}
            </p>
          )}

          <div className="space-y-3">
            {user.role === 'DONOR' && (
              <Button
                variant="primary"
                icon={ArrowRight}
                disabled={isLoading || isTransitioning}
                onClick={() => navigate('/donor')}
                className="w-full"
              >
                Open Donor Dashboard
              </Button>
            )}

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                variant="secondary"
                icon={RefreshCw}
                iconPosition="left"
                disabled={isLoading || isTransitioning}
                onClick={() => void refreshCurrentUser()}
                className="flex-1"
              >
                Verify Session
              </Button>
              <Button
                variant={user.role === 'DONOR' ? 'secondary' : 'primary'}
                icon={LogOut}
                iconPosition="left"
                disabled={isLoading || isTransitioning}
                onClick={logout}
                className="flex-1"
              >
                Logout
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2.5">
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid flex-1 grid-cols-2 gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                disabled={isTransitioning}
                onClick={() => handleTabSelect('register')}
                className={`rounded-full py-2.5 text-xs font-bold tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed ${
                  mode === 'register'
                    ? 'bg-[#3A2016] text-[#FCF4EE] shadow-xs'
                    : 'text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                SIGN UP
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                disabled={isTransitioning}
                onClick={() => handleTabSelect('login')}
                className={`rounded-full py-2.5 text-xs font-bold tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed ${
                  mode === 'login'
                    ? 'bg-[#3A2016] text-[#FCF4EE] shadow-xs'
                    : 'text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                LOGIN
              </button>
            </div>

            {onClose && (
              <button
                type="button"
                disabled={isTransitioning}
                onClick={onClose}
                aria-label="Close authentication and return to overview"
                title="Back to overview"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div key={`panel-${mode}`} className="auth-copy-transition mt-5">
            {mode === 'register' ? (
              <RegisterForm onGoToLogin={() => handleTabSelect('login')} />
            ) : (
              <LoginForm />
            )}
          </div>
        </>
      )}
    </div>
  );
}
