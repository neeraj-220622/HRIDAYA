import type { ReactNode } from 'react';
import {
  AlertCircle,
  HeartHandshake,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { NotificationBell } from '../../components/notifications/NotificationBell';
import {
  InstitutionDesktopNav,
  InstitutionMobileBottomNav,
  type InstitutionNavSectionId,
} from './i-InstitutionNav';
import { InstitutionShell } from './i-InstitutionShell';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import type {
  InstitutionApplication,
  InstitutionDashboardData,
} from './i-institution.types';
import { useInstitutionDashboard } from './i-useInstitutionDashboard';

function getInstitutionInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'IN';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export interface InstitutionDashboardChromeProps {
  institution: InstitutionApplication;
  activeSection?: InstitutionNavSectionId;
  onSelectSection?: (section: InstitutionNavSectionId) => void;
  children: ReactNode;
}

export function InstitutionDashboardChrome({
  institution,
  activeSection,
  onSelectSection,
  children,
}: InstitutionDashboardChromeProps) {
  const { pathname } = useLocation();
  const initials = getInstitutionInitials(institution.name);
  const isProfileActive =
    activeSection !== undefined
      ? activeSection === 'profile'
      : pathname === INSTITUTION_ROUTES.PROFILE;

  const profileTriggerClass =
    'flex min-w-0 max-w-[210px] cursor-pointer items-center gap-2.5 rounded-full border border-[#3A2016] bg-[#3A2016] py-1 pl-1.5 pr-3.5 text-left text-[#FCF4EE] transition-colors duration-150 hover:bg-[#4D2C20] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]';

  const profileContent = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E9B68F] text-xs font-bold tracking-wide text-[#3A2016]">
        {initials}
      </span>
      <span className="hidden min-w-0 sm:block">
        <span className="block truncate text-xs font-semibold">
          {institution.name}
        </span>
        <span className="block truncate text-[10px] font-medium text-[#E9B68F]">
          Profile
        </span>
      </span>
    </>
  );

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#F6E8DF] text-[#2B1A12]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-24 -top-24 h-80 w-80 rounded-[48%_52%_60%_40%] bg-[#E9B68F]/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-28 -right-24 h-96 w-96 rounded-[58%_42%_46%_54%] bg-[#C26A3F]/10"
      />

      <header
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        className="sticky top-0 z-40 border-b border-[rgba(58,32,22,0.10)] bg-[rgba(252,244,238,0.82)] [backdrop-filter:blur(14px)] [-webkit-backdrop-filter:blur(14px)]"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 sm:px-6 lg:grid-cols-[1fr_auto_1fr] lg:px-8">
          {/* LEFT: HRIDAYA Logo, Wordmark & Subtitle */}
          <div className="flex min-w-0 items-center justify-self-start">
            <Link
              to={INSTITUTION_ROUTES.DASHBOARD}
              className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016] shadow-xs">
                <HeartHandshake className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-lg leading-none tracking-[0.06em] text-[#3A2016] sm:text-xl">
                  HRIDAYA
                </span>
                <span className="mt-1 block truncate text-[11px] font-semibold tracking-wide text-[#8A6A5C]">
                  A Little From You
                </span>
              </span>
            </Link>
          </div>

          {/* CENTRE: Dark Deep-Brown Rounded Navigation Pill (Desktop) */}
          <div className="hidden justify-self-center lg:block">
            <InstitutionDesktopNav
              activeSection={activeSection}
              onSelectSection={onSelectSection}
            />
          </div>

          {/* RIGHT: Notification Bell + Institution Name + Avatar + Profile Access */}
          <div className="flex items-center gap-2 justify-self-end">
            <NotificationBell />
            {onSelectSection ? (
              <button
                type="button"
                onClick={() => onSelectSection('profile')}
                aria-label="View Institution Profile"
                aria-current={isProfileActive ? 'page' : undefined}
                className={profileTriggerClass}
              >
                {profileContent}
              </button>
            ) : (
              <Link
                to={INSTITUTION_ROUTES.PROFILE}
                aria-label="View Institution Profile"
                aria-current={isProfileActive ? 'page' : undefined}
                className={profileTriggerClass}
              >
                {profileContent}
              </Link>
            )}

          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:pt-8 lg:px-8 lg:pb-12">
        {children}
      </main>

      <InstitutionMobileBottomNav
        activeSection={activeSection}
        onSelectSection={onSelectSection}
      />
    </div>
  );
}

export interface InstitutionDashboardLayoutProps {
  children: (context: {
    dashboard: InstitutionDashboardData;
    reload: () => Promise<void>;
  }) => ReactNode;
}

export function InstitutionDashboardLayout({
  children,
}: InstitutionDashboardLayoutProps) {
  const { dashboard, redirectPath, isLoading, error, reload } =
    useInstitutionDashboard();

  if (isLoading) {
    return (
      <InstitutionShell subtitle="Institution Operational Dashboard">
        <div className="mx-auto max-w-2xl py-12">
          <Card className="flex items-center justify-center py-12">
            <div role="status" className="flex items-center gap-3 text-sm text-[#8A6A5C]">
              <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
              <span>Verifying approved institution access...</span>
            </div>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (redirectPath) {
    return <Navigate to={redirectPath} replace />;
  }

  if (error || !dashboard) {
    return (
      <InstitutionShell subtitle="Institution Operational Dashboard">
        <div className="mx-auto max-w-2xl py-8">
          <Card className="space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-[#A8382A]"
                aria-hidden="true"
              />
              <div>
                <h1 className="font-display text-2xl text-[#2B1A12]">
                  Unable to load institution dashboard
                </h1>
                <p role="alert" className="mt-1 text-sm text-[#8A6A5C]">
                  {error ?? 'Dashboard data is unavailable right now.'}
                </p>
              </div>
            </div>
            <Button icon={RefreshCw} iconPosition="left" onClick={() => void reload()}>
              Try Again
            </Button>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  return (
    <InstitutionDashboardChrome institution={dashboard.institution}>
      {children({ dashboard, reload })}
    </InstitutionDashboardChrome>
  );
}
