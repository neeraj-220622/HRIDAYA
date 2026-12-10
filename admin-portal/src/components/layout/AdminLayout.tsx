import { useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  HandHeart,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  UserCheck,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { fetchBackendHealth } from '../../services/auth.service';
import type { SystemHealth } from '../../types/admin';
import { AdminBackgroundBubbles } from './AdminBackgroundBubbles';

const PRIMARY_TABS = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/institutions', label: 'Institutions', icon: Building2 },
  { to: '/restaurants', label: 'Restaurants', icon: UtensilsCrossed },
  { to: '/field-officers', label: 'Officers', icon: UserCheck },
  { to: '/users', label: 'Users', icon: Users },
  { to: '/donations', label: 'Operations', icon: HandHeart, aliases: ['/needs'] },
  { to: '/reports', label: 'Analytics', icon: BarChart3 },
] as const;

const MOBILE_MORE_LINKS = [
  { to: '/reports', label: 'Analytics & Reports', icon: BarChart3 },
  { to: '/field-officers', label: 'Field Officers', icon: UserCheck },
  { to: '/users', label: 'User Management', icon: Users },
  { to: '/needs', label: 'Institutional Needs', icon: Package },
  { to: '/settings', label: 'Platform Settings', icon: Settings },
] as const;

export function AdminLayout() {
  const { user, logout } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  useEffect(() => {
    setMobileMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    fetchBackendHealth()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealth(null);
      });
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const isTabActive = (tab: (typeof PRIMARY_TABS)[number]) => {
    if (location.pathname.startsWith(tab.to)) return true;
    if ('aliases' in tab && tab.aliases) {
      return tab.aliases.some((a) => location.pathname.startsWith(a));
    }
    return false;
  };

  const isMobileMoreActive = MOBILE_MORE_LINKS.some((item) =>
    location.pathname.startsWith(item.to)
  );

  const currentMobileTitle =
    [...PRIMARY_TABS, ...MOBILE_MORE_LINKS].find((t) =>
      location.pathname.startsWith(t.to)
    )?.label ?? 'Admin Portal';

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#F6E8DF] pb-24 text-[#2B1A12] md:pb-8">
      <AdminBackgroundBubbles />

      {/* Single-Row Clean Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#EBD4C6]/80 bg-[#FCF4EE]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('/overview')}
            className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
              <HeartHandshake className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-base tracking-[0.05em] text-[#3A2016]">
                  HRIDAYA
                </span>
                <span className="rounded-full bg-[#F2D9C9] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#B85F38] uppercase">
                  Admin
                </span>
              </div>
              <p className="truncate text-[10px] font-semibold text-[#8A6A5C] md:hidden">
                {currentMobileTitle}
              </p>
            </div>
          </button>

          {/* Flat Single-Row Desktop Pills */}
          <nav
            aria-label="Admin workspace navigation"
            className="hidden items-center gap-0.5 lg:flex xl:gap-1"
          >
            {PRIMARY_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = isTabActive(tab);
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors xl:px-3 ${
                    active
                      ? 'bg-[#3A2016] text-[#FCF4EE]'
                      : 'text-[#8A6A5C] hover:bg-[#F2D9C9]/70 hover:text-[#3A2016]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Right Status & Settings */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span
              title={health ? `${health.message} (DB: ${health.database})` : 'API Offline'}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-1 text-[11px] font-semibold text-[#3A2016]"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.database === 'Connected' ? 'bg-emerald-600' : 'bg-[#A8382A]'
                }`}
              />
              <span className="hidden sm:inline">
                {health?.database === 'Connected' ? 'Live DB' : 'Offline'}
              </span>
            </span>

            <NavLink
              to="/settings"
              title="Settings & Session"
              aria-label="Platform Settings"
              className={({ isActive }) =>
                `hidden h-8 w-8 items-center justify-center rounded-full border transition-colors md:inline-flex ${
                  isActive
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] hover:border-[#B85F38]'
                }`
              }
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            </NavLink>

            <button
              type="button"
              onClick={logout}
              title={`Sign out (${user?.email ?? 'Admin'})`}
              aria-label="Sign out"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] transition-colors hover:border-[#A8382A] hover:text-[#A8382A]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Tablet Horizontal Scroll Strip (only md .. < lg, hidden on mobile) */}
        <div className="mx-auto hidden max-w-7xl gap-1 overflow-x-auto border-t border-[#EBD4C6]/60 px-4 py-1.5 sm:px-6 md:flex lg:hidden">
          {PRIMARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = isTabActive(tab);
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
                  active
                    ? 'bg-[#3A2016] text-[#FCF4EE]'
                    : 'text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 pt-5 sm:px-6 sm:pt-6">
        <div key={location.pathname} className="admin-page-enter space-y-5">
          <Outlet />
        </div>
      </main>

      {/* Mobile "More" Drawer Sheet (< md) */}
      {mobileMoreOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-[#2B1A12]/45 backdrop-blur-xs md:hidden"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Additional admin sections"
            className="rounded-t-3xl border-t border-[#EBD4C6] bg-[#FCF4EE] px-4 pt-3 pb-6 shadow-[0_-12px_40px_rgba(43,26,18,0.22)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#EBD4C6]" />
            <div className="mb-3 flex items-center justify-between px-1">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-[#B85F38] uppercase">
                  Admin Navigation
                </p>
                <p className="text-xs text-[#8A6A5C]">
                  {user?.email ?? 'Authorized Admin'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close navigation drawer"
                onClick={() => setMobileMoreOpen(false)}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {MOBILE_MORE_LINKS.map((item) => {
                const Icon = item.icon;
                const active = location.pathname.startsWith(item.to);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-[#3A2016] text-[#FCF4EE]'
                        : 'bg-[#F6E8DF]/65 text-[#3A2016] hover:bg-[#F2D9C9]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  logout();
                }}
                className="mt-1 flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/8 px-3.5 py-2.5 text-left text-sm font-semibold text-[#A8382A]"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Dock (< md) */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#EBD4C6] bg-[#FCF4EE]/95 px-1 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        {[
          { to: '/overview', label: 'Overview', icon: LayoutDashboard },
          { to: '/institutions', label: 'Institutions', icon: Building2 },
          { to: '/restaurants', label: 'Restaurants', icon: UtensilsCrossed },
          { to: '/donations', label: 'Operations', icon: HandHeart },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-semibold ${
                  isActive ? 'text-[#B85F38]' : 'text-[#8A6A5C]'
                }`
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMoreOpen((prev) => !prev)}
          aria-expanded={mobileMoreOpen}
          className={`flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-semibold ${
            mobileMoreOpen || isMobileMoreActive ? 'text-[#B85F38]' : 'text-[#8A6A5C]'
          }`}
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
