import { useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { useAdminAuth } from '../context/AdminAuthContext';
import { getApiBaseUrlLabel } from '../services/api';
import { fetchBackendHealth } from '../services/auth.service';
import type { SystemHealth } from '../types/admin';

export function SettingsPage() {
  const { user, isLoading, authError, refreshSession, logout } =
    useAdminAuth();
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);

  const handleVerifySession = async () => {
    setSessionMsg(null);
    const [verified, healthRes] = await Promise.all([
      refreshSession(),
      fetchBackendHealth().catch(() => null),
    ]);
    if (healthRes) setHealth(healthRes);
    if (verified) {
      setSessionMsg('Live ADMIN session verified against /api/auth/me.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
            <User className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-2xl text-[#2B1A12]">
              {user?.name ?? 'Administrator'}
            </h2>
            <p className="text-xs font-semibold text-[#B85F38]">
              {user?.role ?? 'ADMIN'} · {user?.email ?? ''}
            </p>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 p-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[#8A6A5C]">Account Mode</dt>
            <dd className="font-semibold text-[#2B1A12]">
              Live Authenticated Session
            </dd>
          </div>
          <div>
            <dt className="text-[#8A6A5C]">API Base URL</dt>
            <dd className="font-mono font-semibold text-[#2B1A12]">
              {getApiBaseUrlLabel()}
            </dd>
          </div>
        </dl>
      </div>

      <div className="space-y-4 rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
          <h3 className="font-display text-xl text-[#2B1A12]">
            Security &amp; Session Management
          </h3>
        </div>

        <ul className="space-y-2 text-xs leading-relaxed text-[#8A6A5C]">
          <li>
            • Your signed Admin JWT persists in browser <code>sessionStorage</code> across
            page refreshes and is re-verified against <code>/api/auth/me</code> on load.
          </li>
          <li>
            • All `/api/admin/*` endpoints must independently enforce{' '}
            <code>authenticate</code> + <code>authorizeRoles(&apos;ADMIN&apos;)</code> on the Express backend.
          </li>
          <li>
            • Private institution &amp; restaurant documents are retrieved only via authenticated streams, never public links.
          </li>
        </ul>

        <div className="flex flex-wrap gap-3 pt-2">
          <Button
            variant="secondary"
            icon={RefreshCw}
            iconPosition="left"
            disabled={isLoading}
            onClick={() => void handleVerifySession()}
          >
            {isLoading ? 'Verifying...' : 'Verify Session & API Health'}
          </Button>
          <Button
            variant="primary"
            icon={LogOut}
            iconPosition="left"
            onClick={logout}
          >
            Sign Out
          </Button>
        </div>

        {sessionMsg && (
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3A2016]">
            <CheckCircle2 className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            {sessionMsg}
          </p>
        )}

        {health && (
          <p className="inline-flex items-center gap-1.5 text-xs text-[#8A6A5C]">
            <Server className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            {health.message} · Database: <strong>{health.database}</strong>
          </p>
        )}

        {authError && (
          <p role="alert" className="text-xs font-medium text-[#A8382A]">
            {authError}
          </p>
        )}
      </div>
    </div>
  );
}
