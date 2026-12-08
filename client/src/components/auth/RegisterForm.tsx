import { useState, type FormEvent } from 'react';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { GoogleButton } from './GoogleButton';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterForm() {
  const { isLoading, authError, clearAuthError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [contractBlockedMessage, setContractBlockedMessage] = useState<string | null>(
    null
  );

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
    } else if (password.length < 8) {
      setPasswordError('Password must be at least 8 characters.');
      valid = false;
    } else {
      setPasswordError(undefined);
    }

    return valid;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearAuthError();
    setContractBlockedMessage(null);

    if (!validate()) {
      return;
    }

    // Do not fabricate name, phone, or role when backend requires those fields.
    setContractBlockedMessage(
      'Registration is awaiting backend alignment: POST /api/auth/register currently requires full name, phone number, and role, which are not part of this minimal email-and-password Sign Up step.'
    );
  };

  return (
    <div className="space-y-5">
      <GoogleButton />

      <div className="relative flex items-center py-1">
        <div className="grow border-t border-[#EBD4C6]" />
        <span className="mx-3 shrink-0 text-[11px] font-semibold tracking-wider text-[#8A6A5C]">
          OR CONTINUE WITH EMAIL
        </span>
        <div className="grow border-t border-[#EBD4C6]" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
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
            if (contractBlockedMessage) setContractBlockedMessage(null);
          }}
        />

        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          name="password"
          autoComplete="new-password"
          placeholder="Enter a password (min. 8 characters)"
          value={password}
          disabled={isLoading}
          error={passwordError}
          onChange={(e) => {
            setPassword(e.target.value);
            if (passwordError) setPasswordError(undefined);
            if (contractBlockedMessage) setContractBlockedMessage(null);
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

        {(contractBlockedMessage || authError) && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F2D9C9]/65 px-4 py-3 text-xs leading-relaxed text-[#3A2016]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#A8382A]"
              aria-hidden="true"
            />
            <span>{contractBlockedMessage ?? authError}</span>
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          disabled={isLoading}
          className="w-full"
        >
          {isLoading ? 'Creating Account...' : 'Create Account'}
        </Button>
      </form>
    </div>
  );
}
