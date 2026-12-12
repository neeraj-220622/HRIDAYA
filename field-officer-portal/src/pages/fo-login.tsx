import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  HeartHandshake,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function OfficerLoginPage() {
  const navigate = useNavigate();
  const { isAuthenticated, user, isLoading, authError, login, clearError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (isAuthenticated && user?.role === 'VERIFICATION_OFFICER') {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    clearError();

    if (!email.trim() || !password) {
      setFormError('Please enter your official email and password.');
      return;
    }

    const ok = await login(email.trim(), password);
    if (ok) {
      navigate('/', { replace: true });
    }
  };

  const activeError = formError || authError;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-[#F6E8DF] px-4 py-10 text-[#2B1A12]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <span className="absolute -left-24 top-12 h-72 w-72 rounded-full bg-[#E9B68F]/35" />
        <span className="absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-[#E9B68F]/30" />
      </div>

      <div className="relative z-10 w-full max-w-md rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-7 shadow-[0_10px_32px_rgba(58,32,22,0.10)] backdrop-blur-sm sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E9B68F] text-[#3A2016]">
            <HeartHandshake className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-display text-xl tracking-[0.06em] text-[#3A2016]">
              HRIDAYA
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B85F38]">
              Field Officer Portal
            </p>
          </div>
        </div>

        <h1 className="mt-6 font-display text-3xl text-[#2B1A12]">
          Officer Sign In
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
          Sign in with your authorized HRIDAYA Verification Officer credentials.
        </p>

        {activeError && (
          <div
            role="alert"
            className="mt-4 space-y-2 rounded-2xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-4 py-3 text-xs font-medium text-[#A8382A]"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{activeError}</span>
            </div>
            {/verify your email/i.test(activeError) && (
              <div className="pl-6">
                <Link
                  to={`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                  className="font-bold text-[#3A2016] underline underline-offset-4 hover:text-[#B85F38]"
                >
                  Enter verification code or resend email →
                </Link>
              </div>
            )}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="fo-email"
              className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
            >
              Official Email
            </label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
                aria-hidden="true"
              />
              <input
                id="fo-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="officer@hridaya.org"
                className="h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] pl-10 pr-4 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/65 focus:border-[#B85F38] focus:outline-none focus:ring-2 focus:ring-[#B85F38]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="fo-password"
              className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
                aria-hidden="true"
              />
              <input
                id="fo-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] pl-10 pr-11 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/65 focus:border-[#B85F38] focus:outline-none focus:ring-2 focus:ring-[#B85F38]"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#8A6A5C] hover:text-[#3A2016]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="h-12 w-full rounded-full bg-[#3A2016] text-sm font-semibold text-[#FCF4EE] shadow-sm transition-colors hover:bg-[#B85F38] disabled:opacity-60"
          >
            {isLoading ? 'Signing In...' : 'Sign In to Field Officer Portal'}
          </button>
        </form>

        <div className="mt-4 text-center">
          <Link
            to="/register"
            className="inline-block text-xs font-semibold text-[#B85F38] underline-offset-4 hover:text-[#3A2016] hover:underline sm:text-sm"
          >
            Don&apos;t have an account? Create a new account
          </Link>
        </div>

        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 px-3.5 py-2.5 text-[11px] text-[#8A6A5C]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
          <span>
            Role-restricted internal portal. Only authorized VERIFICATION_OFFICER
            accounts can sign in.
          </span>
        </div>
      </div>
    </div>
  );
}
