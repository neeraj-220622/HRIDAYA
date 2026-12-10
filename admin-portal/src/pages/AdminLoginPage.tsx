import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  HeartHandshake,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { AdminBackgroundBubbles } from '../components/layout/AdminBackgroundBubbles';
import { useAdminAuth } from '../context/AdminAuthContext';
import { fetchBackendHealth } from '../services/auth.service';
import type { SystemHealth } from '../types/admin';

export function AdminLoginPage() {
  const {
    isAuthenticated,
    isLoading,
    authError,
    login,
    clearAuthError,
  } = useAdminAuth();
  const location = useLocation();
  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname || '/overview';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);

  useEffect(() => {
    let active = true;
    fetchBackendHealth()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealth(null);
      });
    return () => {
      active = false;
    };
  }, []);

  if (isAuthenticated) {
    return <Navigate to={fromPath} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearAuthError();
    setValidationError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      setValidationError('Enter a valid administrator email address.');
      return;
    }
    if (!password) {
      setValidationError('Enter your password.');
      return;
    }

    const ok = await login(trimmedEmail, password);
    if (!ok) {
      fetchBackendHealth()
        .then((res) => setHealth(res))
        .catch(() => setHealth(null));
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F6E8DF] px-4 py-10 text-[#2B1A12]">
      <AdminBackgroundBubbles />

      <div className="admin-page-enter relative z-10 grid w-full max-w-4xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-1.5 text-xs font-semibold text-[#3A2016]">
            <HeartHandshake className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            <span>HRIDAYA Internal Operations</span>
          </div>

          <h1 className="font-display text-3xl leading-tight text-[#2B1A12] sm:text-4xl">
            Admin Control &amp; Verification Portal
          </h1>

          <p className="text-sm leading-relaxed text-[#8A6A5C]">
            Authorised administrators manage institution verification workflows,
            restaurant document approvals, field officer assignments, and
            platform integrity from this isolated portal.
          </p>

          <div className="space-y-2.5 rounded-[20px] border border-[#EBD4C6] bg-[#FCF4EE]/90 p-4 text-xs text-[#3A2016]">
            <p className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
              Role-Enforced Access (`ADMIN` only)
            </p>
            <p className="text-[#8A6A5C]">
              Public self-registration for administrators is disabled. Sessions
              are stored strictly in memory and verified against{' '}
              <code>/api/auth/me</code>.
            </p>
            <p className="text-[11px] font-semibold text-[#B85F38]">
              Backend Status:{' '}
              {health
                ? `${health.message} (DB: ${health.database})`
                : 'Backend not reachable on configured VITE_API_URL'}
            </p>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_10px_28px_rgba(80,40,20,0.10)] sm:p-8">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#3A2016] text-[#FCF4EE]">
                <LockKeyhole className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-2xl text-[#2B1A12]">
                  Admin Sign In
                </h2>
                <p className="text-xs text-[#8A6A5C]">
                  Authenticate with your provisioned HRIDAYA administrator account
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              className="mt-6 space-y-4"
            >
              <Input
                label="Admin Email"
                type="email"
                autoComplete="email"
                placeholder="admin@hridaya.org"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter administrator password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="cursor-pointer rounded-lg p-1.5 text-[#8A6A5C] hover:text-[#3A2016]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                }
              />

              {(validationError || authError) && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-4 py-3 text-xs text-[#A8382A]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{validationError || authError}</span>
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                disabled={isLoading}
                className="w-full"
              >
                {isLoading ? 'Signing in...' : 'Sign In to Admin Portal'}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
