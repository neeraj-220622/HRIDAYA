import type { ReactNode } from 'react';
import {
  ArrowLeft,
  ClipboardList,
  HeartHandshake,
  History,
  Home,
  LogOut,
  User,
} from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export type OfficerNavSection = 'dashboard' | 'assignments' | 'history' | 'profile';

export function OfficerShell({
  activeSection,
  title,
  subtitle,
  backTo,
  headerRight,
  children,
}: {
  activeSection: OfficerNavSection;
  title?: string;
  subtitle?: string;
  backTo?: string;
  headerRight?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const navItems: ReadonlyArray<{
    id: OfficerNavSection;
    label: string;
    to: string;
    icon: typeof Home;
  }> = [
    { id: 'dashboard', label: 'Dashboard', to: '/', icon: Home },
    {
      id: 'assignments',
      label: 'Assigned',
      to: '/assignments',
      icon: ClipboardList,
    },
    { id: 'history', label: 'History', to: '/history', icon: History },
    { id: 'profile', label: 'Help', to: '/profile', icon: User },
  ];

  const officerName = user?.name || 'Verification Officer';

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#F6E8DF] text-[#2B1A12]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <span className="absolute -left-24 top-16 h-72 w-72 rounded-full bg-[#E9B68F]/28" />
        <span className="absolute -bottom-24 -right-20 h-96 w-96 rounded-full bg-[#E9B68F]/25" />
      </div>

      <header className="sticky top-0 z-30 border-b border-[#EBD4C6] bg-[#FCF4EE]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1220px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E9B68F] text-[#3A2016]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-lg leading-tight tracking-[0.06em] text-[#3A2016]">
                HRIDAYA
              </span>
              <span className="block text-[11px] font-medium text-[#8A6A5C]">
                Field Officer Portal
              </span>
            </span>
          </Link>

          <nav
            aria-label="Field Officer navigation"
            className="hidden items-center gap-1 rounded-full bg-[#3A2016] p-1.5 shadow-[0_8px_22px_rgba(58,32,22,0.16)] lg:inline-flex"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <NavLink
                  key={item.id}
                  to={item.to}
                  end={item.id === 'dashboard'}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#E9B68F] text-[#3A2016]'
                      : 'text-[#FCF4EE]/85 hover:bg-[#FCF4EE]/10 hover:text-[#FCF4EE]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/profile"
              className="hidden items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9] sm:inline-flex"
              title="Open Profile & Help Support"
            >
              <User className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              <span>{officerName}</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F6E8DF]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="fo-shell-main relative z-10 mx-auto w-full max-w-[1220px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
        {(title || backTo || headerRight) && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {backTo && (
                <button
                  type="button"
                  onClick={() => navigate(backTo)}
                  aria-label="Go back"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] shadow-sm hover:bg-[#F2D9C9]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <div className="min-w-0">
                {title && (
                  <h1 className="truncate font-display text-2xl text-[#2B1A12] sm:text-3xl">
                    {title}
                  </h1>
                )}
                {subtitle && (
                  <p className="mt-0.5 text-xs text-[#8A6A5C] sm:text-sm">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            {headerRight && <div className="shrink-0">{headerRight}</div>}
          </div>
        )}

        {children}
      </main>

      <nav
        aria-label="Field Officer mobile navigation"
        className="fo-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-[#EBD4C6] bg-[#FCF4EE]/95 backdrop-blur-sm lg:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-4 px-2 pt-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <li key={item.id}>
                <NavLink
                  to={item.to}
                  end={item.id === 'dashboard'}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold ${
                    isActive ? 'text-[#B85F38]' : 'text-[#8A6A5C]'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
