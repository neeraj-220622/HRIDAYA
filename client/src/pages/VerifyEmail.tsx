import { ArrowLeft, HeartHandshake } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { EmailVerificationCard } from '../components/auth/EmailVerificationCard';
import { useAuth } from '../context/AuthContext';
import { resolvePostAuthPath } from '../routes/roleRedirect';

export function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    pendingGoogleVerification,
    clearPendingGoogleVerification,
    completeVerifiedSession,
  } = useAuth();

  const mode = searchParams.get('mode') ?? '';
  const queryEmail = searchParams.get('email') ?? '';
  const initialEmail =
    queryEmail || pendingGoogleVerification?.email || '';
  const initialToken = searchParams.get('token') ?? '';
  const sentFlag = searchParams.get('sent') === '1';

  const isGoogleFlow =
    mode === 'google' ||
    (Boolean(pendingGoogleVerification?.verificationToken) &&
      (!queryEmail ||
        queryEmail.toLowerCase() ===
          pendingGoogleVerification?.email.toLowerCase()));

  const activeVerificationToken = isGoogleFlow
    ? pendingGoogleVerification?.verificationToken
    : undefined;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#F6E8DF] text-[#2B1A12]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-[50%_40%_60%_45%] bg-[#EBC9B4]/75 sm:h-96 sm:w-96"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-[46%_54%_50%_50%] bg-[#F2D9C9]/80 sm:h-80 sm:w-80"
      />

      <header className="relative z-10 border-b border-[#EBD4C6] bg-[#FCF4EE]/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-xl tracking-[0.06em] text-[#3A2016]">
                HRIDAYA
              </span>
              <span className="block text-[11px] font-medium text-[#8A6A5C]">
                A Little From You
              </span>
            </span>
          </Link>

          <Link
            to="/login"
            onClick={() => clearPendingGoogleVerification()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Sign In
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-10">
        <div className="w-full rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_12px_36px_rgba(80,40,20,0.09)] sm:p-8">
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
              {isGoogleFlow
                ? 'Google Sign-In · HRIDAYA OTP Verification'
                : 'Account Email Verification'}
            </p>
            <h1 className="mt-1 font-display text-3xl text-[#2B1A12]">
              Confirm your email
            </h1>
          </div>

          <EmailVerificationCard
            initialEmail={initialEmail}
            initialToken={initialToken}
            verificationToken={activeVerificationToken}
            lockEmail={isGoogleFlow && Boolean(initialEmail)}
            statusBanner={
              sentFlag && initialEmail
                ? isGoogleFlow
                  ? `Google identity confirmed. Enter the 6-digit verification code sent to ${initialEmail} to finish signing in.`
                  : `Verification instructions were sent to ${initialEmail}.`
                : null
            }
            onVerifiedSession={(verifiedUser, sessionToken) => {
              completeVerifiedSession(verifiedUser, sessionToken);
              navigate(resolvePostAuthPath(verifiedUser), { replace: true });
            }}
            onProceedToLogin={() => {
              clearPendingGoogleVerification();
              navigate('/login', {
                replace: true,
                state: {
                  successMessage: isGoogleFlow
                    ? 'Email verified successfully. Click Continue with Google to enter your dashboard.'
                    : 'Email verified successfully. Please sign in with your registered email and password.',
                },
              });
            }}
          />
        </div>
      </main>
    </div>
  );
}
