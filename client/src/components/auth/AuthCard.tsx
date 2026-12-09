import { ArrowLeft, HeartHandshake } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getRoleHomePath } from '../../routes/roleRedirect';
import { AUTH_LEFT_COPY, AuthPanel, type AuthMode } from './AuthPanel';

interface AuthCardProps {
  mode: AuthMode;
}

export function AuthCard({ mode }: AuthCardProps) {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const copy = AUTH_LEFT_COPY[mode];

  if (isAuthenticated && user) {
    const targetPath = getRoleHomePath(user.role);
    if (targetPath !== '/') {
      return <Navigate to={targetPath} replace />;
    }
  }

  const handleModeChange = (nextMode: AuthMode) => {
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
          <div key={`copy-${mode}`} className="auth-copy-transition lg:col-span-6">
            <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
              {copy.eyebrow}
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
            <div className="mx-auto w-full max-w-md auth-card-transition">
              <AuthPanel mode={mode} onModeChange={handleModeChange} />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
