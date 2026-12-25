import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  HeartHandshake,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { OfficerBackgroundBubbles } from '../components/fo-background-bubbles';
import { parseApiError } from '../services/api';
import {
  resendOfficerVerificationApi,
  verifyOfficerEmailApi,
} from '../services/fieldOfficer.service';

export function OfficerVerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialEmail = searchParams.get('email') ?? '';
  const initialToken = searchParams.get('token') ?? '';
  const sentFlag = searchParams.get('sent') === '1';

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(
    sentFlag && initialEmail
      ? `Verification instructions sent to ${initialEmail}.`
      : null
  );
  const [verifiedMessage, setVerifiedMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    const tok = initialToken.trim();
    if (!tok) return;
    let active = true;
    setIsVerifying(true);
    setInfo('Verifying your email link...');
    void verifyOfficerEmailApi({ token: tok })
      .then((res) => {
        if (!active) return;
        setEmail(res.email);
        setInfo(null);
        setVerifiedMessage(res.message);
      })
      .catch((err) => {
        if (!active) return;
        setInfo(null);
        setError(parseApiError(err, 'Verification link is invalid or expired.'));
      })
      .finally(() => {
        if (active) setIsVerifying(false);
      });
    return () => {
      active = false;
    };
  }, [initialToken]);

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedOtp = otp.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter your registered Field Officer email address.');
      return;
    }
    if (!/^\d{6}$/.test(trimmedOtp)) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setIsVerifying(true);
    setError(null);
    try {
      const res = await verifyOfficerEmailApi({ email: trimmedEmail, otp: trimmedOtp });
      setVerifiedMessage(res.message);
      setInfo(null);
      setOtp('');
    } catch (err) {
      setError(parseApiError(err, 'Unable to verify code. Please try again.'));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (isResending || cooldown > 0) return;
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter your registered email address first.');
      return;
    }
    setIsResending(true);
    setError(null);
    try {
      const res = await resendOfficerVerificationApi(trimmedEmail);
      setInfo(res.message);
      setCooldown(res.cooldownSeconds || 60);
    } catch (err) {
      setError(parseApiError(err, 'Unable to resend verification code.'));
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-[#F6E8DF] px-4 py-10 text-[#2B1A12]">
      <OfficerBackgroundBubbles />
      <div className="relative z-10 w-full max-w-md rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-7 shadow-[0_10px_32px_rgba(58,32,22,0.10)] sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E9B68F] text-[#3A2016]">
            <HeartHandshake className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-display text-xl tracking-[0.06em] text-[#3A2016]">
              HRIDAYA
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B85F38]">
              Field Officer Email Verification
            </p>
          </div>
        </div>

        <h1 className="mt-5 font-display text-2xl text-[#2B1A12]">
          Verify your email address
        </h1>

        {verifiedMessage ? (
          <div className="mt-4 space-y-4 rounded-2xl border border-[var(--hridaya-success-border)] bg-[var(--hridaya-success-bg)] p-4 text-xs text-[var(--hridaya-success-text)]">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--hridaya-success-icon)]" aria-hidden="true" />
              <p className="font-medium leading-relaxed">{verifiedMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login', { replace: true })}
              className="w-full cursor-pointer rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
            >
              Proceed to Officer Sign In
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3.5 text-xs text-[#6E5043]">
              <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <span>
                Enter the 6-digit OTP code from your email to activate Officer sign-in access.
              </span>
            </div>

            {info && (
              <div className="rounded-xl border border-[#B85F38]/30 bg-white px-3.5 py-2.5 text-xs font-medium text-[#3A2016]">
                {info}
              </div>
            )}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-3.5 py-2.5 text-xs font-medium text-[#A8382A]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleVerify(e)} noValidate className="space-y-3.5">
              <div>
                <label
                  htmlFor="fo-verify-email"
                  className="block text-xs font-semibold text-[#8A6A5C]"
                >
                  Official Email
                </label>
                <input
                  id="fo-verify-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-sm text-[#2B1A12]"
                />
              </div>

              <div>
                <label
                  htmlFor="fo-verify-otp"
                  className="block text-xs font-semibold text-[#8A6A5C]"
                >
                  6-Digit Verification Code
                </label>
                <input
                  id="fo-verify-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="mt-1.5 h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 text-sm text-[#2B1A12]"
                />
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full cursor-pointer rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38] disabled:opacity-60"
              >
                {isVerifying ? 'Verifying...' : 'Verify Email'}
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6] pt-3 text-xs">
              <button
                type="button"
                disabled={isResending || cooldown > 0}
                onClick={() => void handleResend()}
                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#B85F38] hover:text-[#3A2016] disabled:opacity-55"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isResending ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              </button>
              <Link
                to="/login"
                className="inline-flex items-center gap-1 font-semibold text-[#8A6A5C] hover:text-[#3A2016]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Sign In
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
