import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Mail,
  Send,
} from 'lucide-react';
import api from '../../services/api';

export type SupportRoleScope =
  | 'DONOR'
  | 'COMMUNITY_REPRESENTATIVE'
  | 'INSTITUTION_REPRESENTATIVE'
  | 'RESTAURANT_REPRESENTATIVE';

interface FaqItem {
  q: string;
  a: string;
}

interface RoleSupportConfig {
  heading: string;
  subtitle: string;
  topics: string[];
  faqs: FaqItem[];
}

const ROLE_SUPPORT_MAP: Record<SupportRoleScope, RoleSupportConfig> = {
  DONOR: {
    heading: 'Donor Help & Support',
    subtitle: 'Guidance on contributions, pickup coordination, and tracking.',
    topics: [
      'Contribution Problems',
      'Pickup Coordination',
      'Donation Tracking',
      'Account & Email Issues',
    ],
    faqs: [
      {
        q: 'Why does my contribution show Submitted instead of Accepted?',
        a: 'Every contribution awaits Institution acceptance so item capacity is safely reserved. Once accepted, pickup coordination opens automatically.',
      },
      {
        q: 'How do pickup proposals and changes work?',
        a: 'Either you or the Institution can propose a date, time window, and location. The counterparty confirms it or requests changes before you mark Picked Up and Delivered.',
      },
      {
        q: 'When is my donation marked Completed?',
        a: 'Only the receiving Institution confirms physical receipt after delivery, converting reserved quantities into fulfilled quantities on the need.',
      },
      {
        q: 'What should I do if my email or onboarding needs updating?',
        a: 'Use Update Onboarding Details under Personal Details or submit a support request below for account assistance.',
      },
    ],
  },
  COMMUNITY_REPRESENTATIVE: {
    heading: 'Community Representative Support',
    subtitle: 'Support for community groups, drives, and group contributions.',
    topics: [
      'Contribution Problems',
      'Pickup Coordination',
      'Donation Tracking',
      'Community Drives',
    ],
    faqs: [
      {
        q: 'How are community-attributed contributions tracked?',
        a: 'Contributions submitted on behalf of an active community group link directly to that group while keeping your coordinator account audit trail intact.',
      },
      {
        q: 'How does pickup coordination work for drives?',
        a: 'Coordinate pickup date, time, and collection location inside each accepted contribution detail card, then mark Picked Up and Delivered.',
      },
    ],
  },
  INSTITUTION_REPRESENTATIVE: {
    heading: 'Institution Help & Support',
    subtitle: 'Verification, request management, contribution acceptance, and receipts.',
    topics: [
      'Verification',
      'Request Management',
      'Contribution Acceptance',
      'Pickup & Receipt Confirmation',
    ],
    faqs: [
      {
        q: 'How does physical verification affect publishing requests?',
        a: 'Your institution can create and publish needs only after Admin approves physical verification based on the Field Officer inspection report.',
      },
      {
        q: 'Can I edit or close a published request with partial fulfilment?',
        a: 'Yes. Multi-item and single-item requests track reserved vs fulfilled quantities per item. You can close unfulfilled open requests anytime cleanly with a reason.',
      },
      {
        q: 'How do I finalize an incoming donor contribution?',
        a: 'Accept once, agree on pickup coordination, allow pickup & delivery stages to complete, and click Confirm Physical Receipt with actual inspected quantities.',
      },
      {
        q: 'What if a submitted document fails to load?',
        a: 'Use the Re-upload action in Profile or Onboarding Documents so the file is stored in private GridFS storage for Admin and Field Officers.',
      },
    ],
  },
  RESTAURANT_REPRESENTATIVE: {
    heading: 'Restaurant Partner Help & Support',
    subtitle: 'Food offer eligibility, cancellations, pickup coordination, and approval.',
    topics: [
      'Food Offer Eligibility',
      'Offer Cancellation',
      'Pickup Coordination',
      'Account Verification',
    ],
    faqs: [
      {
        q: 'Why was a food offer marked ineligible or rejected by matching?',
        a: 'All surplus offers undergo deterministic rule-based safety checks: non-expired window, sealed hygienic packaging, valid storage temperature for hot/refrigerated items, and food/groceries need alignment.',
      },
      {
        q: 'Can I match cooked meals with non-food items like notebooks?',
        a: 'No. Restaurant matching restricts surplus food offers strictly to FOOD and GROCERIES items.',
      },
      {
        q: 'When do I need a reason to cancel a food offer?',
        a: 'Offers accepted or scheduled for pickup require a mandatory cancellation reason so the receiving institution is notified immediately.',
      },
      {
        q: 'Why can I not access the full workspace yet?',
        a: 'Dashboard operations unlock automatically after Admin approves your FSSAI and identity verification documents.',
      },
    ],
  },
};

const SUPPORT_EMAIL = 'support@hridaya.org';

interface SupportTicketRow {
  id: string;
  category: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  adminNotes: string | null;
  createdAt: string;
}

function parseSupportError(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return err instanceof Error ? err.message : fallback;
}

export function HelpSupportPanel({ role }: { role: SupportRoleScope }) {
  const cfg = ROLE_SUPPORT_MAP[role] ?? ROLE_SUPPORT_MAP.DONOR;
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const [category, setCategory] = useState(cfg.topics[0] ?? 'General');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);

  useEffect(() => {
    setCategory(cfg.topics[0] ?? 'General');
  }, [cfg.topics]);

  useEffect(() => {
    let active = true;
    void api
      .get<{ success: boolean; data?: { tickets?: SupportTicketRow[] } }>(
        '/support/tickets/my'
      )
      .then((res) => {
        if (active && res.data?.data?.tickets) {
          setTickets(res.data.data.tickets);
        }
      })
      .catch(() => {
        // Ignore silent fetch failures on offline tests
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

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitError(null);
    setSubmitSuccess(null);

    if (subject.trim().length < 3) {
      setSubmitError('Please enter a subject of at least 3 characters.');
      return;
    }
    if (message.trim().length < 10) {
      setSubmitError('Please describe your issue in at least 10 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.post<{
        success: boolean;
        data?: { ticket?: SupportTicketRow };
      }>('/support/tickets', {
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      const created = response.data?.data?.ticket;
      if (created) {
        setTickets((prev) => [created, ...prev]);
      }
      setSubject('');
      setMessage('');
      setSubmitSuccess(
        'Your support request has been submitted. HRIDAYA Admin can review and respond.'
      );
    } catch (err) {
      setSubmitError(
        parseSupportError(err, 'Unable to submit support request right now.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 text-xs text-[#2B1A12]">
      <div>
        <p className="font-bold text-[#3A2016]">{cfg.heading}</p>
        <p className="mt-0.5 text-[#8A6A5C]">{cfg.subtitle}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3">
        <div>
          <p className="font-semibold text-[#2B1A12]">Direct Support Desk</p>
          <p className="text-[11px] text-[#8A6A5C]">{SUPPORT_EMAIL}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`HRIDAYA Support (${role})`)}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2016] px-3 py-1.5 text-[11px] font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
          >
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            Email Support
          </a>
          <button
            type="button"
            onClick={() => void handleCopyEmail()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1.5 text-[11px] font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            {copiedEmail ? 'Copied!' : 'Copy Email'}
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#8A6A5C]">
          Frequently Asked Questions
        </p>
        {cfg.faqs.map((faq, idx) => {
          const open = openIndex === idx;
          return (
            <div
              key={faq.q}
              className="overflow-hidden rounded-xl border border-[#EBD4C6] bg-[#FCF4EE]"
            >
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenIndex(open ? null : idx)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#2B1A12] hover:bg-[#F6E8DF]/60"
              >
                <span>{faq.q}</span>
                {open ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#8A6A5C]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8A6A5C]" aria-hidden="true" />
                )}
              </button>
              {open && (
                <p className="border-t border-[#EBD4C6]/75 bg-[#F6E8DF]/50 px-3.5 py-2.5 text-[11px] leading-relaxed text-[#5E453B]">
                  {faq.a}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-2.5 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5"
      >
        <p className="font-bold text-[#3A2016]">Submit a Support Request</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-[#6E5043]">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[#EBD4C6] bg-[#F6E8DF]/60 px-2.5 text-xs text-[#2B1A12]"
            >
              {cfg.topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#6E5043]">
              Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Short summary"
              className="mt-1 h-9 w-full rounded-lg border border-[#EBD4C6] bg-[#F6E8DF]/60 px-2.5 text-xs text-[#2B1A12]"
            />
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#6E5043]">
            Message
          </label>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe your question or issue with IDs/details..."
            className="mt-1 w-full rounded-lg border border-[#EBD4C6] bg-[#F6E8DF]/60 p-2.5 text-xs text-[#2B1A12]"
          />
        </div>

        {submitError && (
          <p role="alert" className="flex items-center gap-1.5 text-[11px] font-medium text-[#A8382A]">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {submitError}
          </p>
        )}
        {submitSuccess && (
          <p role="status" className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {submitSuccess}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-1.5 text-[11px] font-semibold text-[#FCF4EE] hover:bg-[#B85F38] disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          {submitting ? 'Submitting...' : 'Submit Support Request'}
        </button>
      </form>

      {tickets.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#8A6A5C]">
            Your Support Requests ({tickets.length})
          </p>
          <ul className="space-y-1.5">
            {tickets.slice(0, 5).map((t) => (
              <li
                key={t.id}
                className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-[11px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#2B1A12]">{t.subject}</span>
                  <span className="rounded-full bg-[#F2D9C9] px-2 py-0.5 text-[10px] font-bold text-[#3A2016]">
                    {t.status}
                  </span>
                </div>
                <p className="mt-0.5 text-[#8A6A5C]">{t.category}</p>
                {t.adminNotes && (
                  <p className="mt-1 font-medium text-[#B85F38]">
                    Admin note: {t.adminNotes}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
