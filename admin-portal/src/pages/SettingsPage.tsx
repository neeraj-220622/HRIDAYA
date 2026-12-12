import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  HelpCircle,
  LifeBuoy,
  LogOut,
  Mail,
  MessageSquare,
  RefreshCw,
  Server,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { useAdminAuth } from '../context/AdminAuthContext';
import {
  fetchAdminSupportTickets,
  updateAdminSupportTicket,
  type AdminSupportTicket,
  type AdminSupportTicketStatus,
} from '../services/admin.service';
import { getApiBaseUrlLabel } from '../services/api';
import { fetchBackendHealth } from '../services/auth.service';
import type { SystemHealth } from '../types/admin';

const ADMIN_SUPPORT_EMAIL = 'support@hridaya.org';

const ADMIN_FAQS = [
  {
    q: 'Verification management & document inspection',
    a: 'Review pending Institution and Restaurant applications from the Verification & Restaurants tabs. Private documents stream securely from GridFS via authenticated endpoints—if a legacy binary is marked missing, request re-upload from the applicant.',
  },
  {
    q: 'Field Officer assignment & reschedule requests',
    a: 'Assign verified Field Officers in the Inspections view. If an Institution submits a visit reschedule request, review their proposed date/time and reason directly on the assignment card before updating the canonical schedule.',
  },
  {
    q: 'User support & escalation handling',
    a: 'All Donor, Community, Institution, Restaurant, and Field Officer support requests submitted in their profile Help & Support sections appear below so you can triage, record resolution notes, and close tickets.',
  },
];

export function SettingsPage() {
  const { user, isLoading, authError, refreshSession, logout } =
    useAdminAuth();
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const [tickets, setTickets] = useState<AdminSupportTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [ticketsError, setTicketsError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | AdminSupportTicketStatus>('ALL');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setTicketsLoading(true);
    setTicketsError(null);
    const res = await fetchAdminSupportTickets();
    if (res.status === 'LIVE' && res.data) {
      setTickets(res.data);
      const initialNotes: Record<string, string> = {};
      for (const t of res.data) {
        if (t.adminNotes) initialNotes[t.id] = t.adminNotes;
      }
      setNotesDraft((prev) => ({ ...initialNotes, ...prev }));
    } else {
      setTicketsError(res.message ?? 'Unable to load support requests.');
    }
    setTicketsLoading(false);
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const handleCopySupportEmail = async () => {
    try {
      await navigator.clipboard.writeText(ADMIN_SUPPORT_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      setCopiedEmail(false);
    }
  };

  const handleTicketUpdate = async (
    ticketId: string,
    status: AdminSupportTicketStatus
  ) => {
    setUpdatingId(ticketId);
    setTicketsError(null);
    const res = await updateAdminSupportTicket(ticketId, {
      status,
      adminNotes: notesDraft[ticketId]?.trim() || undefined,
    });
    if (res.status === 'LIVE' && res.data) {
      const updated = res.data;
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? updated : t))
      );
    } else {
      setTicketsError(res.message ?? 'Unable to update support ticket.');
    }
    setUpdatingId(null);
  };

  const filteredTickets =
    statusFilter === 'ALL'
      ? tickets
      : tickets.filter((t) => t.status === statusFilter);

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

      {/* Help & Support Guidance + Escalation Desk */}
      <div className="rounded-3xl border border-[#EFE2D5] bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-[#F3EAE0] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FDF2EB] text-[#B85F38]">
              <LifeBuoy className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#3A2016]">
                Help &amp; Support — Admin Operations
              </h2>
              <p className="text-xs text-[#8A6A5C]">
                Verification, officer assignment &amp; platform support guidance
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`mailto:${ADMIN_SUPPORT_EMAIL}?subject=${encodeURIComponent(
                'HRIDAYA Admin Operations Support'
              )}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DFC9B8] bg-[#FFFDF9] px-3.5 py-1.5 text-xs font-semibold text-[#5C4438] hover:border-[#B85F38] hover:text-[#3A2016] transition-colors"
            >
              <Mail className="h-3.5 w-3.5 text-[#B85F38]" />
              {ADMIN_SUPPORT_EMAIL}
            </a>
            <button
              type="button"
              onClick={() => void handleCopySupportEmail()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EFE2D5] bg-[#FAF4ED] px-3 py-1.5 text-xs font-semibold text-[#5C4438] hover:border-[#B85F38] transition-colors"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedEmail ? 'Copied!' : 'Copy'}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {ADMIN_FAQS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-[#EFE2D5] bg-[#FFFDF9] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(expanded ? null : idx)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-bold text-[#3A2016] hover:bg-[#FAF4ED] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <HelpCircle className="h-4 w-4 text-[#B85F38] shrink-0" />
                    {item.q}
                  </span>
                  {expanded ? (
                    <ChevronUp className="h-4 w-4 text-[#8A6A5C] shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#8A6A5C] shrink-0" />
                  )}
                </button>
                {expanded && (
                  <p className="border-t border-[#F3EAE0] px-4 py-3 text-xs leading-relaxed text-[#5C4438]">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* User Support Tickets Queue */}
        <div className="border-t border-[#F3EAE0] pt-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#B85F38]" />
              <h3 className="text-sm font-bold text-[#3A2016]">
                User Support Requests ({tickets.length})
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['ALL', 'OPEN', 'IN_REVIEW', 'RESOLVED'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    statusFilter === tab
                      ? 'bg-[#B85F38] text-white'
                      : 'bg-[#FAF4ED] text-[#5C4438] hover:bg-[#F3EAE0]'
                  }`}
                >
                  {tab === 'ALL'
                    ? 'All'
                    : tab === 'IN_REVIEW'
                    ? 'In Review'
                    : tab === 'OPEN'
                    ? 'Open'
                    : 'Resolved'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => void loadTickets()}
                disabled={ticketsLoading}
                className="inline-flex items-center gap-1 rounded-full border border-[#EFE2D5] px-3 py-1 text-xs font-semibold text-[#5C4438] hover:border-[#B85F38]"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${ticketsLoading ? 'animate-spin' : ''}`}
                />
                Refresh
              </button>
            </div>
          </div>

          {ticketsError && (
            <p role="alert" className="rounded-xl bg-[#FDF0EE] px-3.5 py-2.5 text-xs font-medium text-[#A8382A]">
              {ticketsError}
            </p>
          )}

          {ticketsLoading ? (
            <p className="py-6 text-center text-xs text-[#8A6A5C]">
              Loading support requests...
            </p>
          ) : filteredTickets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFC9B8] bg-[#FFFDF9] p-6 text-center">
              <p className="text-xs font-medium text-[#8A6A5C]">
                No support requests in this category.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTickets.map((ticket) => (
                <div
                  key={ticket.id}
                  className="rounded-2xl border border-[#EFE2D5] bg-[#FFFDF9] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#FAF4ED] px-2.5 py-0.5 text-[11px] font-bold text-[#8E472A]">
                          {ticket.category}
                        </span>
                        <span className="rounded-full bg-[#F3EAE0] px-2.5 py-0.5 text-[11px] font-semibold text-[#5C4438]">
                          {ticket.userRole}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            ticket.status === 'RESOLVED'
                              ? 'bg-[#EAF6EF] text-[#1E6B45]'
                              : ticket.status === 'IN_REVIEW'
                              ? 'bg-[#FEF3D6] text-[#9A6300]'
                              : 'bg-[#FDF0EE] text-[#A8382A]'
                          }`}
                        >
                          {ticket.status.replace('_', ' ')}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-[#3A2016] break-words pt-1">
                        {ticket.subject}
                      </h4>
                      <p className="text-xs text-[#8A6A5C]">
                        From {ticket.userName} ({ticket.userEmail}) ·{' '}
                        {new Date(ticket.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-[#4A2E22] whitespace-pre-wrap break-words rounded-xl bg-white p-3 border border-[#F3EAE0]">
                    {ticket.message}
                  </p>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={notesDraft[ticket.id] ?? ''}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({
                          ...prev,
                          [ticket.id]: e.target.value,
                        }))
                      }
                      placeholder="Add resolution note for the user (optional)..."
                      className="flex-1 rounded-xl border border-[#DFC9B8] bg-white px-3 py-2 text-xs text-[#3A2016] placeholder-[#B09789] focus:border-[#B85F38] focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {(['OPEN', 'IN_REVIEW', 'RESOLVED'] as const).map((nextStatus) => (
                        <button
                          key={nextStatus}
                          type="button"
                          disabled={updatingId === ticket.id}
                          onClick={() => void handleTicketUpdate(ticket.id, nextStatus)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                            ticket.status === nextStatus
                              ? 'bg-[#3A2016] text-white'
                              : 'border border-[#DFC9B8] bg-white text-[#5C4438] hover:border-[#B85F38]'
                          }`}
                        >
                          {nextStatus === 'IN_REVIEW'
                            ? 'Mark In Review'
                            : nextStatus === 'RESOLVED'
                            ? 'Resolve'
                            : 'Reopen'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
