import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import {
  parseAuthServiceError,
  resendVerificationEmailApi,
  verifyEmailOtpOrToken,
} from '../../services/auth.service';
import type { AuthUser } from '../../types/auth';
import { Button } from '../common/Button';
import { Input } from '../common/Input';

export interface EmailVerificationCardProps {
  initialEmail?: string;
  initialToken?: string;
  verificationToken?: string;
  lockEmail?: boolean;
  statusBanner?: string | null;
  onVerified?: (verifiedEmail: string) => void;
  onVerifiedSession?: (user: AuthUser, token: string) => void;
  onProceedToLogin?: () => void;
}

export function EmailVerificationCard({
  initialEmail = '',
  initialToken = '',
  verificationToken,
  lockEmail = false,
  statusBanner,
  onVerified,
  onVerifiedSession,
  onProceedToLogin,
}: EmailVerificationCardProps) {
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(statusBanner ?? null);

  useEffect(() => {
    if (initialEmail && !email) {
      setEmail(initialEmail);
    }
  }, [initialEmail, email]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  useEffect(() => {
    const trimmedToken = initialToken.trim();
    if (!trimmedToken) return;

    let cancelled = false;
    setIsVerifying(true);
    setErrorMessage(null);
    setInfoMessage('Verifying your email link...');

    void verifyEmailOtpOrToken({
      token: trimmedToken,
      ...(verificationToken ? { verificationToken } : {}),
    })
      .then((res) => {
        if (cancelled) return;
        setEmail(res.user.email);
        setSuccessMessage(res.message);
        setInfoMessage(null);
        if (res.token && onVerifiedSession) {
          onVerifiedSession(res.user, res.token);
          return;
        }
        onVerified?.(res.user.email);
      })
      .catch((err) => {
        if (cancelled) return;
        const parsed = parseAuthServiceError(
          err,
          'Verification link is invalid or expired.'
        );
        setInfoMessage(null);
        setErrorMessage(parsed.message);
      })
      .finally(() => {
        if (!cancelled) setIsVerifying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialToken, onVerified, onVerifiedSession, verificationToken]);

  const handleVerifyOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isVerifying) return;

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedOtp = otp.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Enter the registered email address you used at sign-up.');
      return;
    }
    if (!/^\d{6}$/.test(trimmedOtp)) {
      setErrorMessage('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setIsVerifying(true);
    setErrorMessage(null);
    try {
      const res = await verifyEmailOtpOrToken({
        email: trimmedEmail,
        otp: trimmedOtp,
        ...(verificationToken ? { verificationToken } : {}),
      });
      setSuccessMessage(res.message);
      setInfoMessage(null);
      setOtp('');
      if (res.token && onVerifiedSession) {
        onVerifiedSession(res.user, res.token);
        return;
      }
      onVerified?.(res.user.email);
    } catch (err) {
      const parsed = parseAuthServiceError(
        err,
        'Unable to verify email code. Check the code and try again.'
      );
      setErrorMessage(parsed.message);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (isResending || cooldownSeconds > 0) return;

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Enter your registered email address first.');
      return;
    }

    setIsResending(true);
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const res = await resendVerificationEmailApi(trimmedEmail);
      setInfoMessage(res.message);
      setCooldownSeconds(res.cooldownSeconds || 60);
    } catch (err) {
      const parsed = parseAuthServiceError(
        err,
        'Unable to resend verification code right now.'
      );
      setErrorMessage(parsed.message);
    } finally {
      setIsResending(false);
    }
  };

  if (successMessage) {
    return (
      <div
        role="status"
        className="space-y-4 rounded-2xl border border-[var(--hridaya-success-border)] bg-[var(--hridaya-success-bg)] p-5"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--hridaya-success-chip)] text-[var(--hridaya-success-icon)]">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-[#2B1A12]">Email verified</p>
            <p className="mt-1 text-xs leading-relaxed text-[#5E453B]">
              {successMessage}
            </p>
          </div>
        </div>

        {onProceedToLogin && (
          <Button
            type="button"
            variant="primary"
            icon={ArrowRight}
            onClick={onProceedToLogin}
            className="w-full"
          >
            Proceed to Sign In
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/80 p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
          <MailCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-bold text-[#2B1A12]">
            Verify your email address
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
            Enter the 6-digit verification code sent to{' '}
            <strong className="text-[#3A2016]">
              {email || 'your email address'}
            </strong>
            . This confirms your account email only (separate from institutional approval).
          </p>
        </div>
      </div>

      {infoMessage && (
        <div
          role="status"
          className="rounded-xl border border-[#B85F38]/30 bg-[#FCF4EE] px-3.5 py-2.5 text-xs font-medium text-[#3A2016]"
        >
          {infoMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-3.5 py-2.5 text-xs font-medium text-[#A8382A]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleVerifyOtp(e)} noValidate className="space-y-3.5">
        <Input
          label="Registered Email"
          type="email"
          name="verifyEmail"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          disabled={isVerifying || lockEmail}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errorMessage) setErrorMessage(null);
          }}
        />

        <Input
          label="6-Digit Verification Code (OTP)"
          type="text"
          inputMode="numeric"
          maxLength={6}
          name="verificationOtp"
          placeholder="123456"
          value={otp}
          disabled={isVerifying}
          onChange={(e) => {
            setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
            if (errorMessage) setErrorMessage(null);
          }}
        />

        <Button
          type="submit"
          variant="primary"
          disabled={isVerifying}
          className="w-full"
        >
          {isVerifying ? 'Verifying...' : 'Verify Email'}
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6] pt-3 text-xs">
        <button
          type="button"
          disabled={isResending || cooldownSeconds > 0}
          onClick={() => void handleResend()}
          className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#B85F38] hover:text-[#3A2016] disabled:cursor-not-allowed disabled:opacity-55"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isResending ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {isResending
            ? 'Sending...'
            : cooldownSeconds > 0
              ? `Resend available in ${cooldownSeconds}s`
              : 'Resend verification code'}
        </button>

        {onProceedToLogin && (
          <button
            type="button"
            onClick={onProceedToLogin}
            className="cursor-pointer font-semibold text-[#8A6A5C] hover:text-[#3A2016]"
          >
            Back to Sign In
          </button>
        )}
      </div>
    </div>
  );
}
