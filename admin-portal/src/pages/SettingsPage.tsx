import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Database,
  HelpCircle,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { useAdminAuth } from '../context/AdminAuthContext';
import { fetchBackendHealth } from '../services/auth.service';
import type { SystemHealth } from '../types/admin';
import { AdminSupportDesk } from '../components/AdminSupportDesk';

type ProfilePanelKey = 'account' | 'security' | 'governance';

function getInitials(name?: string): string {
  if (!name) return 'AD';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function SettingsPage() {
  const { user, token, logout, refreshSession } = useAdminAuth();
  const [openPanel, setOpenPanel] = useState<ProfilePanelKey | null>('account');
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [verifyingSession, setVerifyingSession] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const runHealthCheck = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const h = await fetchBackendHealth();
      setHealth(h);
    } catch {
      setHealth({
        success: false,
        message: 'Express API unreachable',
        database: 'DISCONNECTED',
        timestamp: new Date().toISOString(),
      });
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    void runHealthCheck();
  }, [runHealthCheck]);

  const handleVerifySession = async () => {
    setVerifyingSession(true);
    setStatusFeedback(null);
    const updatedUser = await refreshSession();
    if (updatedUser) {
      setStatusFeedback(`Verified live ADMIN session for ${updatedUser.email}.`);
    } else {
      setStatusFeedback('Session verification failed or expired.');
    }
    setVerifyingSession(false);
  };

  const togglePanel = (key: ProfilePanelKey) => {
    setOpenPanel((prev) => (prev === key ? null : key));
  };

  const displayName = user?.name ?? 'HRIDAYA Administrator';
  const displayEmail = user?.email ?? 'Not available';
  const dbLabel =
    health?.database && health.database !== 'DISCONNECTED'
      ? health.database
      : health
      ? 'Offline'
      : 'Checking...';

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-4">
      {/* Centered Consistent HRIDAYA Profile Identity */}
      <section className="rounded-3xl border border-[#EBD4C6] bg-[#FCF4EE] px-6 py-7 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[28px] bg-[#E9B68F]/70 font-display text-2xl tracking-wider text-[#3A2016] shadow-xs">
          {getInitials(displayName)}
        </div>

        <h1 className="mt-4 font-display text-2xl text-[#2B1A12]">
          {displayName}
        </h1>

        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#3A2016]/20 bg-[#F6E8DF] px-3 py-0.5 text-[11px] font-bold tracking-wider text-[#B85F38] uppercase">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{user?.role ?? 'ADMIN'}</span>
        </div>

        <p className="mt-2 text-xs text-[#8A6A5C]">{displayEmail}</p>

        {/* 3-Tile Quick Summary Strip */}
        <div className="mt-6 grid grid-cols-3 gap-2.5 text-left">
          <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3">
            <p className="text-[10px] font-semibold tracking-wider text-[#8A6A5C] uppercase">
              Access Scope
            </p>
            <p className="mt-1 truncate text-xs font-bold text-[#2B1A12]">
              Full Platform Ops
            </p>
          </div>
          <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3">
            <p className="text-[10px] font-semibold tracking-wider text-[#8A6A5C] uppercase">
              Session
            </p>
            <p className="mt-1 truncate text-xs font-bold text-[#2B1A12]">
              {token ? 'Active JWT' : 'Inactive'}
            </p>
          </div>
          <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-3">
            <p className="text-[10px] font-semibold tracking-wider text-[#8A6A5C] uppercase">
              MongoDB
            </p>
            <p className="mt-1 truncate text-xs font-bold text-[#2B1A12]">
              {dbLabel}
            </p>
          </div>
        </div>
      </section>

      {statusFeedback && (
        <div
          role="status"
          className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3 text-xs font-medium text-[#3A2016]"
        >
          {statusFeedback}
        </div>
      )}

      {/* Consistent Accordion Details Container */}
      <section className="divide-y divide-[#EBD4C6] overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]">
        {/* Panel 1: Personal & Account Details */}
        <div>
          <button
            type="button"
            onClick={() => togglePanel('account')}
            className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#F6E8DF]/50"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6E8DF] text-[#B85F38]">
                <User className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#2B1A12]">
                  Account Details
                </p>
                <p className="text-[11px] text-[#8A6A5C]">
                  Administrator identity, role binding, and identifier
                </p>
              </div>
            </div>
            {openPanel === 'account' ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#8A6A5C]" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-[#8A6A5C]" />
            )}
          </button>

          {openPanel === 'account' && (
            <div className="border-t border-[#EBD4C6]/70 bg-[#F6E8DF]/35 px-5 py-4">
              <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[#8A6A5C]">Full Name</dt>
                  <dd className="mt-0.5 font-semibold text-[#2B1A12]">
                    {displayName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8A6A5C]">Email Address</dt>
                  <dd className="mt-0.5 font-semibold text-[#2B1A12]">
                    {displayEmail}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8A6A5C]">Canonical Role</dt>
                  <dd className="mt-0.5 font-semibold text-[#2B1A12]">
                    {user?.role ?? 'ADMIN'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8A6A5C]">User Record ID</dt>
                  <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#2B1A12]">
                    {user?.id ?? 'N/A'}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>

        {/* Panel 2: Session & Backend Security */}
        <div>
          <button
            type="button"
            onClick={() => togglePanel('security')}
            className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#F6E8DF]/50"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6E8DF] text-[#B85F38]">
                <Lock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#2B1A12]">
                  Security & Live Session
                </p>
                <p className="text-[11px] text-[#8A6A5C]">
                  Verify live JWT authentication and Express API connectivity
                </p>
              </div>
            </div>
            {openPanel === 'security' ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#8A6A5C]" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-[#8A6A5C]" />
            )}
          </button>

          {openPanel === 'security' && (
            <div className="space-y-4 border-t border-[#EBD4C6]/70 bg-[#F6E8DF]/35 px-5 py-4">
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                  <p className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
                    Express Health
                  </p>
                  <p className="mt-1 font-semibold text-[#2B1A12]">
                    {health?.message ?? 'Checking API...'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
                  <p className="text-[10px] font-semibold text-[#8A6A5C] uppercase">
                    Auth Guard
                  </p>
                  <p className="mt-1 font-semibold text-[#2B1A12]">
                    Bearer Token + ADMIN Role
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  icon={RefreshCw}
                  disabled={verifyingSession}
                  onClick={() => void handleVerifySession()}
                >
                  {verifyingSession ? 'Verifying...' : 'Verify Live Session'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  icon={Database}
                  disabled={checkingHealth}
                  onClick={() => void runHealthCheck()}
                >
                  {checkingHealth ? 'Checking...' : 'Refresh API Health'}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Panel 3: Operations & Governance Policy */}
        <div>
          <button
            type="button"
            onClick={() => togglePanel('governance')}
            className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#F6E8DF]/50"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6E8DF] text-[#B85F38]">
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#2B1A12]">
                  Admin Governance Rules
                </p>
                <p className="text-[11px] text-[#8A6A5C]">
                  Verification boundaries and audit trail policy
                </p>
              </div>
            </div>
            {openPanel === 'governance' ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#8A6A5C]" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-[#8A6A5C]" />
            )}
          </button>

          {openPanel === 'governance' && (
            <ul className="space-y-2 border-t border-[#EBD4C6]/70 bg-[#F6E8DF]/35 px-5 py-4 text-xs text-[#5E4133]">
              <li>
                • Institutions require an assigned Field Officer inspection and submitted inspection report before final approval.
              </li>
              <li>
                • Restaurant partners undergo Admin document review (FSSAI & owner KYC) with no physical inspection assignment.
              </li>
              <li>
                • Every approval, rejection, correction request, and officer reassignment is recorded in AdminAuditLogs.
              </li>
            </ul>
          )}
        </div>
      </section>

      <AdminSupportDesk />

      {/* Bottom Sign Out Button inside Profile */}
      <button
        type="button"
        onClick={logout}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-5 py-3.5 text-sm font-bold text-[#A8382A] transition-colors hover:bg-[#A8382A]/16"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        <span>Sign Out of Admin Portal</span>
      </button>
    </div>
  );
}
