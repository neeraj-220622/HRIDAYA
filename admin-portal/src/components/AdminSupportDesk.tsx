import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, HelpCircle, LifeBuoy, Mail, MessageSquare, RefreshCw } from 'lucide-react';
import {
  fetchAdminSupportTickets,
  updateAdminSupportTicket,
  type AdminSupportTicket,
  type AdminSupportTicketStatus,
} from '../services/admin.service';

const SUPPORT_EMAIL = 'support@hridaya.org';
const FAQS = [
  {
    q: 'Verification management & document inspection',
    a: 'Review pending Institution and Restaurant applications from the Verification & Restaurants tabs. Private documents stream securely from GridFS via authenticated endpoints. If a legacy binary is missing, request a re-upload from the applicant.',
  },
  {
    q: 'Field Officer assignment & reschedule requests',
    a: 'Assign verified Field Officers in Inspections. Review an institution’s proposed date, time, and reason before updating the canonical schedule.',
  },
  {
    q: 'User support & escalation handling',
    a: 'Support requests from Donors, Communities, Institutions, Restaurants, and Field Officers appear below for triage, resolution notes, and closure.',
  },
];

export function AdminSupportDesk() {
  const [tickets, setTickets] = useState<AdminSupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | AdminSupportTicketStatus>('ALL');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await fetchAdminSupportTickets();
    if (result.status === 'LIVE' && result.data) {
      setTickets(result.data);
      setNotes((prev) => {
        const next = { ...prev };
        for (const ticket of result.data ?? []) {
          if (next[ticket.id] === undefined) next[ticket.id] = ticket.adminNotes ?? '';
        }
        return next;
      });
    } else {
      setError(result.message ?? 'Unable to load support requests.');
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const updateTicket = async (ticketId: string, status: AdminSupportTicketStatus) => {
    setUpdatingId(ticketId);
    setError(null);
    const result = await updateAdminSupportTicket(ticketId, {
      status,
      adminNotes: notes[ticketId]?.trim() || undefined,
    });
    if (result.status === 'LIVE' && result.data) {
      setTickets((current) => current.map((ticket) => ticket.id === ticketId ? result.data! : ticket));
    } else {
      setError(result.message ?? 'Unable to update support ticket.');
    }
    setUpdatingId(null);
  };

  const filtered = filter === 'ALL' ? tickets : tickets.filter((ticket) => ticket.status === filter);

  return (
    <section className="space-y-5 rounded-3xl border border-[#EFE2D5] bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3EAE0] pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FDF2EB] text-[#B85F38]"><LifeBuoy className="h-5 w-5" aria-hidden="true" /></span>
          <div><h2 className="text-base font-bold text-[#3A2016]">Help &amp; Support — Admin Operations</h2><p className="text-xs text-[#8A6A5C]">Verification, officer assignment, and platform support</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('HRIDAYA Admin Operations Support')}`} className="inline-flex items-center gap-1.5 rounded-full border border-[#DFC9B8] bg-[#FFFDF9] px-3.5 py-1.5 text-xs font-semibold text-[#5C4438]"><Mail className="h-3.5 w-3.5 text-[#B85F38]" />{SUPPORT_EMAIL}</a>
          <button type="button" onClick={() => { void navigator.clipboard.writeText(SUPPORT_EMAIL).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); }).catch(() => setCopied(false)); }} className="inline-flex items-center gap-1.5 rounded-full border border-[#EFE2D5] bg-[#FAF4ED] px-3 py-1.5 text-xs font-semibold text-[#5C4438]"><Copy className="h-3.5 w-3.5" />{copied ? 'Copied!' : 'Copy'}</button>
        </div>
      </div>

      <div className="space-y-2">
        {FAQS.map((faq, index) => {
          const expanded = openFaq === index;
          return <div key={faq.q} className="overflow-hidden rounded-2xl border border-[#EFE2D5] bg-[#FFFDF9]">
            <button type="button" onClick={() => setOpenFaq(expanded ? null : index)} aria-expanded={expanded} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-bold text-[#3A2016]"><span className="inline-flex items-center gap-2"><HelpCircle className="h-4 w-4 text-[#B85F38]" />{faq.q}</span>{expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button>
            {expanded && <p className="border-t border-[#F3EAE0] px-4 py-3 text-xs leading-relaxed text-[#5C4438]">{faq.a}</p>}
          </div>;
        })}
      </div>

      <div className="space-y-4 border-t border-[#F3EAE0] pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#3A2016]"><MessageSquare className="h-4 w-4 text-[#B85F38]" />User Support Requests ({tickets.length})</h3>
          <div className="flex flex-wrap gap-2">
            {(['ALL', 'OPEN', 'IN_REVIEW', 'RESOLVED'] as const).map((status) => <button key={status} type="button" onClick={() => setFilter(status)} className={`rounded-full px-3 py-1 text-xs font-semibold ${filter === status ? 'bg-[#B85F38] text-white' : 'bg-[#FAF4ED] text-[#5C4438]'}`}>{status === 'ALL' ? 'All' : status.replace('_', ' ')}</button>)}
            <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-1 rounded-full border border-[#EFE2D5] px-3 py-1 text-xs font-semibold text-[#5C4438]"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh</button>
          </div>
        </div>
        {error && <p role="alert" className="rounded-xl bg-[#FDF0EE] px-3.5 py-2.5 text-xs font-medium text-[#A8382A]">{error}</p>}
        {loading ? <p className="py-6 text-center text-xs text-[#8A6A5C]">Loading support requests...</p> : filtered.length === 0 ? <p className="rounded-2xl border border-dashed border-[#DFC9B8] p-6 text-center text-xs text-[#8A6A5C]">No support requests in this category.</p> : <div className="space-y-3">
          {filtered.map((ticket) => <article key={ticket.id} className="space-y-3 rounded-2xl border border-[#EFE2D5] bg-[#FFFDF9] p-4">
            <div className="flex flex-wrap items-center gap-2 text-[11px]"><span className="rounded-full bg-[#FAF4ED] px-2.5 py-0.5 font-bold text-[#8E472A]">{ticket.category}</span><span className="rounded-full bg-[#F3EAE0] px-2.5 py-0.5 font-semibold text-[#5C4438]">{ticket.userRole}</span><span className="rounded-full bg-[#FDF0EE] px-2.5 py-0.5 font-bold text-[#A8382A]">{ticket.status.replace('_', ' ')}</span></div>
            <h4 className="text-sm font-bold text-[#3A2016]">{ticket.subject}</h4>
            <p className="text-xs text-[#8A6A5C]">From {ticket.userName} ({ticket.userEmail}) · {new Date(ticket.createdAt).toLocaleString()}</p>
            <p className="whitespace-pre-wrap break-words rounded-xl border border-[#F3EAE0] bg-white p-3 text-xs leading-relaxed text-[#4A2E22]">{ticket.message}</p>
            <div className="flex flex-col gap-2 sm:flex-row"><input value={notes[ticket.id] ?? ''} onChange={(event) => setNotes((current) => ({ ...current, [ticket.id]: event.target.value }))} placeholder="Optional resolution note for the user" className="min-w-0 flex-1 rounded-xl border border-[#DFC9B8] bg-white px-3 py-2 text-xs text-[#3A2016]" />
              {(['OPEN', 'IN_REVIEW', 'RESOLVED'] as const).map((status) => <button key={status} type="button" disabled={updatingId === ticket.id} onClick={() => void updateTicket(ticket.id, status)} className={`rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${ticket.status === status ? 'bg-[#3A2016] text-white' : 'border border-[#DFC9B8] bg-white text-[#5C4438]'}`}>{status === 'IN_REVIEW' ? 'Mark In Review' : status === 'RESOLVED' ? 'Resolve' : 'Reopen'}</button>)}
            </div>
          </article>)}
        </div>}
      </div>
    </section>
  );
}
