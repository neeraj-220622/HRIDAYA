import type { ReactNode } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  HeartHandshake,
  Loader2,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../context/AuthContext';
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
  isPreviewMode?: boolean;
  activeSection?: InstitutionNavSectionId;
  onSelectSection?: (section: InstitutionNavSectionId) => void;
  onPreviewCreateAction?: () => void;
  children: ReactNode;
}

export function InstitutionDashboardChrome({
  institution,
  isPreviewMode = false,
  activeSection,
  onSelectSection,
  onPreviewCreateAction,
  children,
}: InstitutionDashboardChromeProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const initials = getInstitutionInitials(institution.name);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const profileTriggerClass =
    'flex min-w-0 max-w-[200px] cursor-pointer items-center gap-2.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] py-1 pl-1.5 pr-3 text-left transition-colors hover:border-[#B85F38]/50 hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]';

  const profileContent = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#3A2016] text-xs font-bold tracking-wide text-[#FCF4EE]">
        {initials}
      </span>
      <span className="hidden min-w-0 sm:block">
        <span className="block truncate text-xs font-semibold text-[#2B1A12]">
          {institution.name}
        </span>
        <span className="block truncate text-[10px] font-medium text-[#8A6A5C]">
          {isPreviewMode ? 'Preview Profile' : 'Profile'}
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
              to={
                isPreviewMode
                  ? INSTITUTION_ROUTES.DASHBOARD_PREVIEW
                  : INSTITUTION_ROUTES.DASHBOARD
              }
              onClick={
                isPreviewMode && onSelectSection
                  ? (event) => {
                      event.preventDefault();
                      onSelectSection('home');
                    }
                  : undefined
              }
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
              onPreviewCreateAction={onPreviewCreateAction}
            />
          </div>

          {/* RIGHT: Institution Name + Avatar + Profile Access (+ Logout) */}
          <div className="flex items-center gap-2 justify-self-end">
            {onSelectSection ? (
              <button
                type="button"
                onClick={() => onSelectSection('profile')}
                aria-label="View Institution Profile"
                className={profileTriggerClass}
              >
                {profileContent}
              </button>
            ) : (
              <Link
                to={INSTITUTION_ROUTES.PROFILE}
                aria-label="View Institution Profile"
                className={profileTriggerClass}
              >
                {profileContent}
              </Link>
            )}

            {isPreviewMode && (
              <Link
                to={INSTITUTION_ROUTES.PENDING}
                title="Back to Verification Status"
                className="hidden items-center gap-1 rounded-full border border-[#B85F38]/40 bg-[#FCF4EE] px-3 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] xl:inline-flex"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                <span>Status</span>
              </Link>
            )}

            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              aria-label="Logout"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] transition-colors hover:border-[#3A2016] hover:bg-[#3A2016] hover:text-[#FCF4EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {isPreviewMode && (
        <div
          role="region"
          aria-label="Preview mode notice"
          className="relative z-20 border-b border-[#B85F38]/35 bg-[#3A2016] text-[#FCF4EE]"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs sm:px-6 lg:px-8">
            <p className="flex items-start gap-2 leading-relaxed sm:items-center">
              <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[#E9B68F] sm:mt-0" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-[#E9B68F]">PREVIEW MODE</strong> — This is
                a demonstration of your future institution dashboard. Your institution must be
                approved before operational features become available.
              </span>
            </p>
            <Link
              to={INSTITUTION_ROUTES.PENDING}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#B85F38] px-3.5 py-1 text-[11px] font-semibold text-[#FCF4EE] transition-colors hover:bg-[#C26A3F]"
            >
              Back to Verification Tracker
            </Link>
          </div>
        </div>
      )}

      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:pt-8 lg:px-8 lg:pb-12">
        {children}
      </main>

      <InstitutionMobileBottomNav
        activeSection={activeSection}
        onSelectSection={onSelectSection}
        onPreviewCreateAction={onPreviewCreateAction}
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
