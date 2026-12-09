import type { ReactNode } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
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

export interface InstitutionDashboardChromeProps {
  institution: InstitutionApplication;
  isPreviewMode?: boolean;
  activeSection?: InstitutionNavSectionId;
  onSelectSection?: (section: InstitutionNavSectionId) => void;
  children: ReactNode;
}

export function InstitutionDashboardChrome({
  institution,
  isPreviewMode = false,
  activeSection,
  onSelectSection,
  children,
}: InstitutionDashboardChromeProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#F6E8DF] text-[#2B1A12]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-24 -top-24 h-80 w-80 rounded-[48%_52%_60%_40%] bg-[#E9B68F]/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-28 -right-24 h-96 w-96 rounded-[58%_42%_46%_54%] bg-[#C26A3F]/10"
      />

      <header className="sticky top-0 z-30 border-b border-[#EBD4C6] bg-[#FCF4EE]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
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
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-2">
                <span className="font-display text-lg tracking-[0.06em] text-[#3A2016] sm:text-xl">
                  HRIDAYA
                </span>
                {isPreviewMode ? (
                  <span className="hidden items-center gap-1 rounded-full border border-[#B85F38]/40 bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#B85F38] sm:inline-flex">
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    Preview Mode
                  </span>
                ) : (
                  <span className="hidden items-center gap-1 rounded-full border border-[#B85F38]/30 bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#3A2016] sm:inline-flex">
                    <BadgeCheck className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
                    Verified
                  </span>
                )}
              </span>
              <span className="block truncate text-[11px] font-medium text-[#8A6A5C]">
                {institution.name}
              </span>
            </span>
          </Link>

          <InstitutionDesktopNav
            activeSection={activeSection}
            onSelectSection={onSelectSection}
          />

          <div className="flex shrink-0 items-center gap-2">
            {isPreviewMode ? (
              <Link
                to={INSTITUTION_ROUTES.PENDING}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#B85F38]/40 bg-[#F6E8DF] px-3.5 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                <span className="hidden sm:inline">Verification Status</span>
                <span className="sm:hidden">Status</span>
              </Link>
            ) : (
              <Link
                to={INSTITUTION_ROUTES.PROFILE}
                className="hidden rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] sm:inline-flex"
              >
                {institution.representative.fullName}
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-3.5 py-2 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Logout</span>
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
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#B85F38] px-3 py-1 text-[11px] font-semibold text-[#FCF4EE] transition-colors hover:bg-[#C26A3F]"
            >
              Back to Verification Tracker
            </Link>
          </div>
        </div>
      )}

      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:py-10 lg:px-8">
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
