import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { resolvePostAuthPath } from '../../routes/roleRedirect';
import type { AuthUser } from '../../types/auth';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { GoogleButton } from './GoogleButton';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface RedirectState {
  from?: { pathname?: string };
  successMessage?: string;
}

export function LoginForm() {
  const { login, isLoading, authError, authErrorCode, clearAuthError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const initialSuccessNotice =
    (location.state as RedirectState | null)?.successMessage ?? null;
  const [statusNotice, setStatusNotice] = useState<string | null>(initialSuccessNotice);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();

  const validate = (): boolean => {
    const trimmedEmail = email.trim();
    let valid = true;

    if (!trimmedEmail) {
      setEmailError('Email address is required.');
      valid = false;
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError('Please enter a valid email address.');
      valid = false;
    } else {
      setEmailError(undefined);
    }

    if (!password) {
      setPasswordError('Password is required.');
      valid = false;
    } else {
      setPasswordError(undefined);
    }

    return valid;
  };

  const handleRedirectAfterAuth = (authenticatedUser?: AuthUser) => {
    const fromPath = (location.state as RedirectState | null)?.from?.pathname;
    if (authenticatedUser) {
      navigate(resolvePostAuthPath(authenticatedUser, fromPath), {
        replace: true,
      });
      return;
    }

    if (fromPath && fromPath !== '/login' && fromPath !== '/register') {
      navigate(fromPath, { replace: true });
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearAuthError();
    setStatusNotice(null);

    if (!validate()) {
      return;
    }

    const authenticatedUser = await login({
      email: email.trim(),
      password,
    });

    if (authenticatedUser) {
      handleRedirectAfterAuth(authenticatedUser);
    }
  };

  return (
    <div className="space-y-5">
      {statusNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[#B85F38]/35 bg-[#F2D9C9]/65 px-4 py-3 text-xs leading-relaxed text-[#3A2016]"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
            aria-hidden="true"
          />
          <span>{statusNotice}</span>
        </div>
      )}

      <GoogleButton onSuccess={handleRedirectAfterAuth} />

      <div className="relative flex items-center py-1">
        <div className="grow border-t border-[#EBD4C6]" />
        <span className="mx-3 shrink-0 text-[11px] font-semibold tracking-wider text-[#8A6A5C]">
          OR CONTINUE WITH EMAIL
        </span>
        <div className="grow border-t border-[#EBD4C6]" />
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        <Input
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          disabled={isLoading}
          error={emailError}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailError) setEmailError(undefined);
            if (authError) clearAuthError();
          }}
        />

        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          name="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          disabled={isLoading}
          error={passwordError}
          onChange={(e) => {
            setPassword(e.target.value);
            if (passwordError) setPasswordError(undefined);
            if (authError) clearAuthError();
          }}
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#8A6A5C] transition-colors hover:bg-[#F2D9C9] hover:text-[#3A2016] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          }
        />

        {authError && (
          <div
            role="alert"
            className="space-y-2 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs leading-relaxed text-[#A8382A]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{authError}</span>
            </div>
            {authErrorCode === 'EMAIL_NOT_VERIFIED' && (
              <div className="pl-6">
                <Link
                  to={`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                  className="inline-flex font-bold text-[#3A2016] underline underline-offset-4 hover:text-[#B85F38]"
                >
                  Enter verification code or resend email →
                </Link>
              </div>
            )}
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          disabled={isLoading}
          className="w-full"
        >
          {isLoading ? 'Signing in...' : 'Login'}
        </Button>
      </form>
    </div>
  );
}
