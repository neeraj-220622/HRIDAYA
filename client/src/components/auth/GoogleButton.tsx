import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  SIGNUP_ROLE_OPTIONS,
  type AuthUser,
  type SignupRole,
} from '../../types/auth';
import { loadGoogleIdentityScript } from '../../utils/googleIdentity';
import { Button } from '../common/Button';
import { Input } from '../common/Input';

const INDIAN_PHONE_PATTERN = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;

export interface GoogleButtonProps {
  selectedRole?: SignupRole;
  onSuccess?: (user: AuthUser) => void;
}

export function GoogleButton({ selectedRole, onSuccess }: GoogleButtonProps) {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
  const { loginWithGoogle, isLoading, clearAuthError } = useAuth();
  const buttonContainerRef = useRef<HTMLDivElement>(null);
  const roleSelectId = useId();

  const [scriptReady, setScriptReady] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [pendingCredential, setPendingCredential] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<SignupRole>(selectedRole ?? 'DONOR');
  const [phoneError, setPhoneError] = useState<string | undefined>();
  const credentialHandlerRef = useRef<(credential: string) => Promise<void>>(
    async () => undefined
  );

  useEffect(() => {
    if (selectedRole) {
      setRole(selectedRole);
    }
  }, [selectedRole]);

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      clearAuthError();
      const outcome = await loginWithGoogle({ credential });

      if (outcome.ok && outcome.user) {
        setPendingCredential(null);
        onSuccess?.(outcome.user);
        return;
      }

      if (outcome.requiresRegistrationDetails) {
        if (selectedRole) {
          setRole(selectedRole);
        }
        setPendingCredential(credential);
        return;
      }

      setPendingCredential(null);
    },
    [clearAuthError, loginWithGoogle, onSuccess, selectedRole]
  );

  credentialHandlerRef.current = handleGoogleCredential;

  useEffect(() => {
    if (!googleClientId || pendingCredential) {
      return;
    }

    let cancelled = false;

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled) {
          return;
        }
        const googleId = window.google?.accounts?.id;
        const container = buttonContainerRef.current;
        if (!googleId || !container) {
          setScriptError('Google Sign-In is currently unavailable.');
          return;
        }

        container.innerHTML = '';
        googleId.initialize({
          client_id: googleClientId,
          callback: (response) => {
            if (response.credential) {
              void credentialHandlerRef.current(response.credential);
            }
          },
        });

        const width = Math.min(Math.max(container.clientWidth || 320, 240), 400);
        googleId.renderButton(container, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width,
        });
        setScriptReady(true);
        setScriptError(null);
      })
      .catch(() => {
        if (!cancelled) {
          setScriptError('Unable to load Google Sign-In. You can still sign in with email.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [googleClientId, pendingCredential]);

  const handleCompleteRegistration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!pendingCredential) {
      return;
    }

    const trimmedPhone = phone.trim();
    if (!trimmedPhone) {
      setPhoneError('Phone number is required.');
      return;
    }
    if (!INDIAN_PHONE_PATTERN.test(trimmedPhone)) {
      setPhoneError('Enter a valid 10-digit Indian mobile number.');
      return;
    }

    setPhoneError(undefined);
    clearAuthError();

    const outcome = await loginWithGoogle({
      credential: pendingCredential,
      phone: trimmedPhone,
      role,
    });

    if (outcome.ok && outcome.user) {
      setPendingCredential(null);
      setPhone('');
      onSuccess?.(outcome.user);
    } else if (!outcome.requiresRegistrationDetails) {
      setPendingCredential(null);
    }
  };

  if (pendingCredential) {
    return (
      <form
        onSubmit={(e) => void handleCompleteRegistration(e)}
        noValidate
        className="space-y-3.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4"
      >
        <div>
          <p className="text-sm font-bold text-[#2B1A12]">
            Complete your Google sign-up
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
            Your Google identity is verified. Add your mobile number and role to
            finish creating your HRIDAYA account.
          </p>
        </div>

        <Input
          label="Phone number"
          type="tel"
          name="googlePhone"
          autoComplete="tel"
          placeholder="9876543210"
          value={phone}
          disabled={isLoading}
          error={phoneError}
          onChange={(e) => {
            setPhone(e.target.value);
            if (phoneError) setPhoneError(undefined);
            clearAuthError();
          }}
        />

        <div className="w-full">
          <label
            htmlFor={roleSelectId}
            className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
          >
            I am joining as
          </label>
          <select
            id={roleSelectId}
            name="googleRole"
            value={role}
            disabled={isLoading}
            onChange={(e) => {
              setRole(e.target.value as SignupRole);
              clearAuthError();
            }}
            className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] transition-colors focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {SIGNUP_ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2.5 pt-1">
          <Button
            type="button"
            variant="secondary"
            disabled={isLoading}
            onClick={() => {
              setPendingCredential(null);
              setPhoneError(undefined);
              clearAuthError();
            }}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isLoading}
            className="flex-1"
          >
            {isLoading ? 'Completing...' : 'Continue'}
          </Button>
        </div>
      </form>
    );
  }

  if (!googleClientId || scriptError) {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        title={scriptError || 'Google Client ID is not configured'}
        className="flex h-12 w-full cursor-not-allowed items-center justify-between rounded-full border border-[#EBD4C6] bg-[#F6E8DF]/75 px-4 text-sm font-semibold text-[#8A6A5C] opacity-80"
      >
        <span className="flex items-center gap-2.5">
          <GoogleIcon />
          <span>Continue with Google</span>
        </span>
        <span className="rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A6A5C]">
          {scriptError ? 'Unavailable' : 'Not configured'}
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <div
        className={`relative flex min-h-[44px] w-full items-center justify-center ${
          isLoading ? 'pointer-events-none opacity-60' : ''
        }`}
      >
        <div
          ref={buttonContainerRef}
          className="flex w-full justify-center"
          aria-label="Continue with Google"
        />
        {!scriptReady && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] text-xs font-medium text-[#8A6A5C]">
            <Loader2 className="h-4 w-4 animate-spin text-[#B85F38]" aria-hidden="true" />
            <span>Loading Google Sign-In...</span>
          </div>
        )}
      </div>
      {isLoading && (
        <p className="text-center text-xs font-medium text-[#8A6A5C]">
          Verifying Google sign-in...
        </p>
      )}
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12z"
      />
      <path
        fill="#34A853"
        d="M3.6 7.4l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 4.9z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3-2.4c-.8.6-1.9 1.1-3.4 1.1-2.6 0-4.9-1.7-5.7-4.1l-3.2 2.5c1.5 3.1 4.8 5.3 8.9 5.3z"
      />
      <path
        fill="#4285F4"
        d="M21.1 14.2c0-.5-.1-.9-.1-1.3H12v3.9h5.4c-.3 1.2-1 2.1-2 2.8l3 2.4c1.8-1.7 2.7-4.1 2.7-7.8z"
      />
    </svg>
  );
}
