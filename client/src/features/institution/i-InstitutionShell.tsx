import type { ReactNode } from 'react';
import { ArrowLeft, HeartHandshake, LogOut } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export interface InstitutionShellProps {
  subtitle: string;
  lockDesktopViewport?: boolean;
  wideContainer?: boolean;
  children: ReactNode;
}

export function InstitutionShell({
  subtitle,
  lockDesktopViewport = false,
  wideContainer = false,
  children,
}: InstitutionShellProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div
      className={`relative flex min-h-screen flex-col overflow-x-hidden bg-[#F6E8DF] text-[#2B1A12] ${
        lockDesktopViewport ? 'lg:h-screen lg:overflow-hidden' : ''
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-24 -top-24 h-80 w-80 rounded-[48%_52%_60%_40%] bg-[#E9B68F]/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-28 -right-24 h-96 w-96 rounded-[58%_42%_46%_54%] bg-[#C26A3F]/10"
      />

      <header className="sticky top-0 z-20 shrink-0 border-b border-[#EBD4C6] bg-[#FCF4EE]/95 backdrop-blur-sm">
        <div
          className={`mx-auto flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8 ${
            wideContainer ? 'max-w-7xl' : 'max-w-6xl'
          }`}
        >
          <div className="flex items-center gap-4">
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
                  {subtitle}
                </span>
              </span>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {user && (
              <span className="hidden rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-medium text-[#3A2016] sm:inline-block">
                {user.name}
              </span>
            )}

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Home
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main
        className={`relative z-10 mx-auto w-full flex-1 px-4 sm:px-6 lg:px-8 ${
          wideContainer ? 'max-w-7xl' : 'max-w-6xl'
        } ${
          lockDesktopViewport
            ? 'flex flex-col py-6 lg:min-h-0 lg:overflow-hidden lg:py-8'
            : 'py-8 lg:py-10'
        }`}
      >
        {children}
      </main>
    </div>
  );
}
