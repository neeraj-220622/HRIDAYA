import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  HelpCircle,
  Mail,
  Send,
  ShieldCheck,
  User,
} from 'lucide-react';
import { OfficerShell } from '../components/fo-shell';
import { useAuth } from '../context/AuthContext';
import { parseApiError } from '../services/api';
import {
  createOfficerSupportTicketApi,
  fetchMyOfficerSupportTicketsApi,
  type OfficerSupportTicket,
} from '../services/fieldOfficer.service';

const OFFICER_FAQS = [
  {
    q: 'Why do I not see a newly discussed institution in My Assignments?',
    a: 'Only inspections explicitly assigned to your verified VERIFICATION_OFFICER account by Admin appear under Assigned. Ask HRIDAYA Admin if an assignment belongs to another officer or needs reassignment.',
  },
  {
    q: 'How do I inspect submitted institution documents securely?',
    a: 'Open the assigned institution page and click View or Download next to any uploaded document. Documents stream through authenticated backend endpoints — never direct public links.',
  },
  {
    q: 'How do visit reschedule requests work?',
    a: 'You or the institution can request a new date and time slot with a reason. The reschedule status stays pending until Admin or the authorized coordination workflow updates the schedule.',
  },
  {
    q: 'Do checklist scores automatically approve or reject institutions?',
    a: 'No. Your physical inspection answers, evidence photos, and report provide verified findings only; final approval or rejection decisions remain strictly Admin-only.',
  },
];

const SUPPORT_EMAIL = 'support@hridaya.org';

export function OfficerProfilePage() {
  const { user } = useAuth();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const [category, setCategory] = useState('Inspection Assignments');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [ticketSuccess, setTicketSuccess] = useState<string | null>(null);
  const [tickets, setTickets] = useState<OfficerSupportTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);

  useEffect(() => {
    let active = true;
    void fetchMyOfficerSupportTicketsApi()
      .then((list) => {
        if (active) setTickets(list);
      })
      .catch(() => {
        // Keep form operational even if history read fails silently
      })
      .finally(() => {
        if (active) setLoadingTickets(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      setCopiedEmail(false);
    }
  };

  const handleSubmitTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setTicketError(null);
    setTicketSuccess(null);

    if (subject.trim().length < 3) {
      setTicketError('Please enter a short subject (at least 3 characters).');
      return;
    }
    if (message.trim().length < 10) {
      setTicketError('Please describe the issue in at least 10 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createOfficerSupportTicketApi({
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      setTickets((prev) => [created, ...prev]);
      setSubject('');
      setMessage('');
      setTicketSuccess('Support request sent to HRIDAYA coordination team.');
    } catch (err) {
      setTicketError(parseApiError(err, 'Unable to submit support request right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <OfficerShell
      activeSection="profile"
      title="Officer Profile & Support"
      subtitle="Account details, inspection guidelines, and direct Field Officer support."
      backTo="/"
    >
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
              <User className="h-7 w-7" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-2xl text-[#2B1A12]">
                {user?.name ?? 'Verification Officer'}
              </h2>
              <p className="text-xs font-semibold text-[#B85F38]">
                {user?.role ?? 'VERIFICATION_OFFICER'} · {user?.email ?? ''}
              </p>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3.5 text-xs text-[#6E5043]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
            <span>
              Your Field Officer access is enforced via authenticated JWT sessions scoped to your assigned inspections and evidence uploads.
            </span>
          </div>
        </section>

        <section className="space-y-5 rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            <h2 className="font-display text-2xl text-[#2B1A12]">
              Help &amp; Support
            </h2>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 p-4 text-xs">
            <div>
              <p className="font-bold text-[#2B1A12]">Field Operations Support Desk</p>
              <p className="mt-0.5 text-[#8A6A5C]">
                Direct help for assignments, evidence uploads, and report PDFs: {SUPPORT_EMAIL}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Field Officer Support Request')}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2016] px-3.5 py-2 font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                Email Support
              </a>
              <button
                type="button"
                onClick={() => void handleCopyEmail()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 py-2 font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {copiedEmail ? 'Copied!' : 'Copy Email'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A6A5C]">
              Frequently Asked Questions
            </h3>
            {OFFICER_FAQS.map((item, idx) => {
              const open = openFaqIndex === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]"
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenFaqIndex(open ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left text-xs font-bold text-[#2B1A12] hover:bg-[#F6E8DF]/65"
                  >
                    <span>{item.q}</span>
                    {open ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#8A6A5C]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#8A6A5C]" aria-hidden="true" />
                    )}
                  </button>
                  {open && (
                    <p className="border-t border-[#EBD4C6]/75 bg-[#F6E8DF]/55 px-4 py-3 text-xs leading-relaxed text-[#5E453B]">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => void handleSubmitTicket(e)}
            className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4"
          >
            <h3 className="text-sm font-bold text-[#2B1A12]">
              Submit Support Request
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#5E453B]">
                  Topic
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12]"
                >
                  <option value="Inspection Assignments">Inspection Assignments</option>
                  <option value="Document Inspection">Document Inspection</option>
                  <option value="Visit Rescheduling">Visit Rescheduling</option>
                  <option value="Inspection Report Submission">Inspection Report Submission</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5E453B]">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of the issue"
                  className="mt-1 h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E453B]">
                Details
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Include assignment code or institution name if relevant..."
                className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3 text-xs text-[#2B1A12]"
              />
            </div>

            {ticketError && (
              <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-[#A8382A]">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ticketError}
              </p>
            )}
            {ticketSuccess && (
              <p role="status" className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {ticketSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38] disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? 'Submitting...' : 'Submit Support Request'}
            </button>
          </form>

          {!loadingTickets && tickets.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A6A5C]">
                Your Recent Support Requests ({tickets.length})
              </h3>
              <ul className="space-y-2">
                {tickets.slice(0, 5).map((t) => (
                  <li
                    key={t.id}
                    className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#2B1A12]">{t.subject}</span>
                      <span className="rounded-full bg-[#F2D9C9] px-2.5 py-0.5 text-[10px] font-bold text-[#3A2016]">
                        {t.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[#6E5043]">{t.category}</p>
                    {t.adminNotes && (
                      <p className="mt-1 text-[11px] font-medium text-[#B85F38]">
                        Admin response: {t.adminNotes}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </OfficerShell>
  );
}
