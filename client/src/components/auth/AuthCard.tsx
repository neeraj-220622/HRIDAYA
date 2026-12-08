import { ArrowLeft, CheckCircle2, HeartHandshake, LogOut, RefreshCw } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../common/Button';
import { LoginForm } from './LoginForm';
import { RegisterForm } from './RegisterForm';

export type AuthMode = 'register' | 'login';

interface AuthCardProps {
  mode: AuthMode;
}

const LEFT_COPY: Record<
  AuthMode,
  { heading: string; supporting: string; footerLine: string }
> = {
  register: {
    heading: 'Be part of something meaningful.',
    supporting:
      "Your little contribution can help meet someone's genuine needs. Join HRIDAYA and become part of a community that turns care into action.",
    footerLine: 'A little from you can mean a lot.',
  },
  login: {
    heading: 'Welcome back.',
    supporting:
      'Reconnect with the needs you care about and continue your journey with HRIDAYA.',
    footerLine: 'Your kindness continues here.',
  },
};

export function AuthCard({ mode }: AuthCardProps) {
  const navigate = useNavigate();
  const {
    user,
    isAuthenticated,
    isLoading,
    authError,
    logout,
    refreshCurrentUser,
    clearAuthError,
  } = useAuth();

  const copy = LEFT_COPY[mode];

  const handleModeChange = (nextMode: AuthMode) => {
    if (nextMode === mode) {
      return;
    }
    clearAuthError();
    navigate(nextMode === 'register' ? '/register' : '/login');
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#F6E8DF] text-[#2B1A12] flex flex-col">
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
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Home
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div
            key={`copy-${mode}`}
            className="auth-copy-transition lg:col-span-6"
          >
            <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
              {mode === 'register' ? 'Join HRIDAYA' : 'Member Sign In'}
            </p>
            <h1 className="mt-3 font-display text-3xl leading-[1.15] text-[#2B1A12] sm:text-4xl lg:text-5xl">
              {copy.heading}
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-[#8A6A5C] sm:text-lg">
              {copy.supporting}
            </p>
            <p className="mt-5 text-sm font-semibold text-[#B85F38]">
              {copy.footerLine}
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="mx-auto w-full max-w-md rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_10px_30px_rgba(80,40,20,0.10)] sm:p-8">
              {isAuthenticated && user ? (
                <div className="space-y-5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-display text-2xl text-[#2B1A12]">
                        Signed in
                      </h2>
                      <p className="text-xs text-[#8A6A5C]">
                        Active HRIDAYA session (in-memory)
                      </p>
                    </div>
                  </div>

                  <dl className="space-y-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#8A6A5C]">Name</dt>
                      <dd className="font-semibold text-[#2B1A12]">{user.name}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#8A6A5C]">Email</dt>
                      <dd className="font-medium text-[#2B1A12] break-all">
                        {user.email}
                      </dd>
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

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <Button
                      variant="secondary"
                      icon={RefreshCw}
                      iconPosition="left"
                      disabled={isLoading}
                      onClick={() => void refreshCurrentUser()}
                      className="flex-1"
                    >
                      Verify Session
                    </Button>
                    <Button
                      variant="primary"
                      icon={LogOut}
                      iconPosition="left"
                      disabled={isLoading}
                      onClick={logout}
                      className="flex-1"
                    >
                      Logout
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="grid grid-cols-2 gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'register'}
                      onClick={() => handleModeChange('register')}
                      className={`rounded-full py-2.5 text-xs font-bold tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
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
                      onClick={() => handleModeChange('login')}
                      className={`rounded-full py-2.5 text-xs font-bold tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                        mode === 'login'
                          ? 'bg-[#3A2016] text-[#FCF4EE] shadow-xs'
                          : 'text-[#8A6A5C] hover:text-[#3A2016]'
                      }`}
                    >
                      LOGIN
                    </button>
                  </div>

                  <div key={`panel-${mode}`} className="auth-card-transition mt-6">
                    {mode === 'register' ? <RegisterForm /> : <LoginForm />}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
