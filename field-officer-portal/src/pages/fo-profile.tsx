import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Edit3,
  Eye,
  FileText,
  LogOut,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { OfficerShell } from '../components/fo-shell';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../hooks/useNotifications';
import { parseApiError } from '../services/api';
import {
  fetchOfficerOwnDocumentBlob,
  fetchOfficerProfile,
  updateOfficerProfile,
  createOfficerSupportTicketApi,
  fetchMyOfficerSupportTicketsApi,
} from '../services/fieldOfficer.service';
import type { OfficerProfileResponse } from '../types/fieldOfficer';
import type { OfficerSupportTicket } from '../services/fieldOfficer.service';

type ProfilePanelKey = 'personal' | 'credentials' | 'documents' | 'session';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso?: string | null): string {
  if (!iso) return 'Not available';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not available';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'FO';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function OfficerProfilePage() {
  const navigate = useNavigate();
  const { user, logout, refreshSession, updateAuthUser, authError } = useAuth();
  const { unreadCount, showToast, refreshNotifications } = useNotifications();

  const [data, setData] = useState<OfficerProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openPanel, setOpenPanel] = useState<ProfilePanelKey | null>('personal');

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    name: '',
    phone: '',
    houseAndStreet: '',
    city: '',
    district: '',
    state: '',
    pinCode: '',
  });

  const [openingDocId, setOpeningDocId] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [verifyingSession, setVerifyingSession] = useState(false);
  const [sessionStatusMsg, setSessionStatusMsg] = useState<string | null>(null);
  const [tickets, setTickets] = useState<OfficerSupportTicket[]>([]);
  const [ticketCategory, setTicketCategory] = useState('Inspection Assignments');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [ticketSuccess, setTicketSuccess] = useState<string | null>(null);
  const [ticketSubmitting, setTicketSubmitting] = useState(false);

  const loadProfile = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchOfficerProfile();
      setData(res);
      setFormState({
        name: res.user.name ?? '',
        phone: res.user.phone ?? '',
        houseAndStreet: res.profile?.address.houseAndStreet ?? '',
        city: res.profile?.address.city ?? '',
        district: res.profile?.address.district ?? '',
        state: res.profile?.address.state ?? '',
        pinCode: res.profile?.address.pinCode ?? '',
      });
    } catch (err) {
      setError(parseApiError(err, 'Unable to load Field Officer profile.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProfile();
  }, []);

  useEffect(() => {
    void fetchMyOfficerSupportTicketsApi().then(setTickets).catch(() => undefined);
  }, []);

  const handleSupportTicketSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTicketError(null);
    setTicketSuccess(null);
    setTicketSubmitting(true);
    try {
      const created = await createOfficerSupportTicketApi({
        category: ticketCategory,
        subject: ticketSubject.trim(),
        message: ticketMessage.trim(),
      });
      setTickets((current) => [created, ...current]);
      setTicketSubject('');
      setTicketMessage('');
      setTicketSuccess('Your support request was sent to the Admin team.');
    } catch (err) {
      setTicketError(parseApiError(err, 'Unable to submit the support request.'));
    } finally {
      setTicketSubmitting(false);
    }
  };

  const togglePanel = (key: ProfilePanelKey) => {
    setOpenPanel((prev) => (prev === key ? null : key));
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    if (formState.name.trim().length < 2) {
      setSaveError('Full name must be at least 2 characters.');
      return;
    }
    if (formState.phone.trim() && !/^\d{10}$/.test(formState.phone.trim())) {
      setSaveError('Phone number must be a valid 10-digit mobile number.');
      return;
    }
    if (
      data?.profile &&
      formState.pinCode.trim() &&
      !/^\d{6}$/.test(formState.pinCode.trim())
    ) {
      setSaveError('PIN code must be a valid 6-digit code.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateOfficerProfile({
        name: formState.name.trim(),
        ...(formState.phone.trim() ? { phone: formState.phone.trim() } : {}),
        ...(data?.profile
          ? {
              address: {
                ...(formState.houseAndStreet.trim()
                  ? { houseAndStreet: formState.houseAndStreet.trim() }
                  : {}),
                ...(formState.city.trim() ? { city: formState.city.trim() } : {}),
                ...(formState.district.trim()
                  ? { district: formState.district.trim() }
                  : {}),
                ...(formState.state.trim() ? { state: formState.state.trim() } : {}),
                ...(formState.pinCode.trim()
                  ? { pinCode: formState.pinCode.trim() }
                  : {}),
              },
            }
          : {}),
      });
      setData(updated);
      updateAuthUser({
        name: updated.user.name,
        phone: updated.user.phone,
      });
      setEditing(false);
      showToast({
        toastType: 'SUCCESS',
        title: 'Profile Updated',
        message: 'Your Field Officer profile details were saved.',
      });
    } catch (err) {
      setSaveError(parseApiError(err, 'Failed to update profile details.'));
    } finally {
      setSaving(false);
    }
  };

  const handleViewDocument = async (documentId: string, originalName: string) => {
    setDocError(null);
    setOpeningDocId(documentId);
    try {
      const blob = await fetchOfficerOwnDocumentBlob(documentId);
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        const a = document.createElement('a');
        a.href = url;
        a.download = originalName;
        a.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setDocError(parseApiError(err, 'Unable to open verification document.'));
    } finally {
      setOpeningDocId(null);
    }
  };

  const handleVerifySession = async () => {
    setSessionStatusMsg(null);
    setVerifyingSession(true);
    try {
      const verified = await refreshSession();
      await refreshNotifications();
      if (verified) {
        setSessionStatusMsg('Active Field Officer session verified with HRIDAYA server.');
      }
    } finally {
      setVerifyingSession(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const displayName = data?.user.name || user?.name || 'Verification Officer';
  const displayEmail = data?.user.email || user?.email || '';
  const displayPhone = data?.user.phone || user?.phone || '';
  const profile = data?.profile ?? null;
  const stats = data?.stats ?? {
    assigned: 0,
    scheduled: 0,
    inProgress: 0,
    completedReports: 0,
    compliantReports: 0,
    issuesFoundReports: 0,
  };

  return (
    <OfficerShell
      activeSection="profile"
      title="Officer Profile"
      subtitle="Manage your HRIDAYA Field Verification Officer profile, credentials, and session."
      backTo="/"
    >
      <div className="mx-auto max-w-2xl space-y-5">
        {loading ? (
          <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center text-sm text-[#8A6A5C]">
            Loading Field Officer profile...
          </div>
        ) : error ? (
          <div className="rounded-[26px] border border-[#A8382A]/35 bg-[#FCF4EE]/95 p-6 text-center">
            <AlertTriangle className="mx-auto h-7 w-7 text-[#A8382A]" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-[#A8382A]">{error}</p>
            <button
              type="button"
              onClick={() => void loadProfile()}
              className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : null}

        {/* Officer Identity Card */}
        <section className="relative overflow-hidden rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 text-center shadow-[0_6px_24px_rgba(58,32,22,0.06)] sm:p-7">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#E9B68F]/25"
          />
          <div className="relative z-10 flex flex-col items-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] font-display text-2xl text-[#3A2016] shadow-xs">
              {getInitials(displayName)}
            </div>
            <h2 className="mt-4 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              {displayName}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#3A2016] px-3 py-1 text-[11px] font-semibold tracking-wider text-[#FCF4EE]">
                <BadgeCheck className="h-3.5 w-3.5 text-[#E9B68F]" aria-hidden="true" />
                VERIFICATION OFFICER
              </span>
              {data?.assignedRegion && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-[11px] font-semibold text-[#3A2016]">
                  <MapPin className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
                  {data.assignedRegion}
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-xs text-[#8A6A5C]">
              {displayEmail && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  {displayEmail}
                </span>
              )}
              {displayPhone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  {displayPhone}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Inspection Activity Stats */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]/95 p-4 text-center shadow-xs">
            <p className="font-display text-2xl text-[#2B1A12]">{stats.assigned}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#8A6A5C]">
              Total Assigned
            </p>
          </div>
          <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]/95 p-4 text-center shadow-xs">
            <p className="font-display text-2xl text-[#2B1A12]">{stats.scheduled}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#8A6A5C]">
              Scheduled
            </p>
          </div>
          <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]/95 p-4 text-center shadow-xs">
            <p className="font-display text-2xl text-[#2B1A12]">{stats.inProgress}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#8A6A5C]">
              In Progress
            </p>
          </div>
          <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]/95 p-4 text-center shadow-xs">
            <p className="font-display text-2xl text-[#B85F38]">
              {stats.completedReports}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#8A6A5C]">
              Reports Filed
            </p>
          </div>
        </section>

        {/* Accordion Profile Sections */}
        <section className="overflow-hidden rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <div className="divide-y divide-[#EBD4C6]">
            {/* Personal & Contact Details */}
            <div>
              <button
                type="button"
                aria-expanded={openPanel === 'personal'}
                onClick={() => togglePanel('personal')}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#F6E8DF]/65"
              >
                <span className="flex items-center gap-3">
                  <User className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      Personal &amp; Contact Details
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      Name, mobile number, assigned region, and address
                    </span>
                  </span>
                </span>
                {openPanel === 'personal' ? (
                  <ChevronDown className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                )}
              </button>

              {openPanel === 'personal' && (
                <div className="space-y-3 bg-[#F6E8DF]/60 px-5 pb-5 pt-3 text-xs text-[#2B1A12]">
                  {!editing ? (
                    <>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <p>
                          <strong className="text-[#8A6A5C]">Full Name:</strong>{' '}
                          {displayName}
                        </p>
                        <p>
                          <strong className="text-[#8A6A5C]">Email:</strong>{' '}
                          {displayEmail || 'N/A'}
                        </p>
                        <p>
                          <strong className="text-[#8A6A5C]">Phone:</strong>{' '}
                          {displayPhone || 'Not provided'}
                        </p>
                        <p>
                          <strong className="text-[#8A6A5C]">Member Since:</strong>{' '}
                          {formatDate(data?.user.createdAt)}
                        </p>
                        {profile?.dateOfBirth && (
                          <p>
                            <strong className="text-[#8A6A5C]">Date of Birth:</strong>{' '}
                            {formatDate(profile.dateOfBirth)}
                          </p>
                        )}
                        {data?.assignedRegion && (
                          <p>
                            <strong className="text-[#8A6A5C]">Region:</strong>{' '}
                            {data.assignedRegion}
                          </p>
                        )}
                      </div>

                      {profile?.address && (
                        <p className="pt-1">
                          <strong className="text-[#8A6A5C]">Address:</strong>{' '}
                          {[
                            profile.address.houseAndStreet,
                            profile.address.city,
                            profile.address.district,
                            profile.address.state,
                            profile.address.pinCode,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                      )}

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSaveError(null);
                            setEditing(true);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#B85F38] bg-[#FCF4EE] px-4 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                          Edit Contact Details
                        </button>
                      </div>
                    </>
                  ) : (
                    <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3">
                      {saveError && (
                        <div
                          role="alert"
                          className="rounded-xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-3 py-2 text-xs font-medium text-[#A8382A]"
                        >
                          {saveError}
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#8A6A5C]">
                            Full Name
                          </label>
                          <input
                            type="text"
                            value={formState.name}
                            onChange={(e) =>
                              setFormState((s) => ({ ...s, name: e.target.value }))
                            }
                            className="h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#8A6A5C]">
                            Mobile Number (10 digits)
                          </label>
                          <input
                            type="tel"
                            value={formState.phone}
                            onChange={(e) =>
                              setFormState((s) => ({ ...s, phone: e.target.value }))
                            }
                            className="h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                          />
                        </div>
                      </div>

                      {profile && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-[11px] font-semibold text-[#8A6A5C]">
                              House / Street
                            </label>
                            <input
                              type="text"
                              value={formState.houseAndStreet}
                              onChange={(e) =>
                                setFormState((s) => ({
                                  ...s,
                                  houseAndStreet: e.target.value,
                                }))
                              }
                              className="h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#8A6A5C]">
                              City
                            </label>
                            <input
                              type="text"
                              value={formState.city}
                              onChange={(e) =>
                                setFormState((s) => ({ ...s, city: e.target.value }))
                              }
                              className="h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#8A6A5C]">
                              District
                            </label>
                            <input
                              type="text"
                              value={formState.district}
                              onChange={(e) =>
                                setFormState((s) => ({ ...s, district: e.target.value }))
                              }
                              className="h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#8A6A5C]">
                              State
                            </label>
                            <input
                              type="text"
                              value={formState.state}
                              onChange={(e) =>
                                setFormState((s) => ({ ...s, state: e.target.value }))
                              }
                              className="h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#8A6A5C]">
                              PIN Code
                            </label>
                            <input
                              type="text"
                              value={formState.pinCode}
                              onChange={(e) =>
                                setFormState((s) => ({ ...s, pinCode: e.target.value }))
                              }
                              className="h-10 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="submit"
                          disabled={saving}
                          className="cursor-pointer rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:opacity-60"
                        >
                          {saving ? 'Saving...' : 'Save Changes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing(false)}
                          className="cursor-pointer rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* Qualification & Experience */}
            <div>
              <button
                type="button"
                aria-expanded={openPanel === 'credentials'}
                onClick={() => togglePanel('credentials')}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#F6E8DF]/65"
              >
                <span className="flex items-center gap-3">
                  <Award className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      Qualification &amp; Experience
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      Academic credentials and field inspection background
                    </span>
                  </span>
                </span>
                {openPanel === 'credentials' ? (
                  <ChevronDown className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                )}
              </button>

              {openPanel === 'credentials' && (
                <div className="space-y-2.5 bg-[#F6E8DF]/60 px-5 pb-5 pt-3 text-xs text-[#2B1A12]">
                  {profile ? (
                    <>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <p>
                          <strong className="text-[#8A6A5C]">Qualification:</strong>{' '}
                          {profile.qualification.highestQualification}
                        </p>
                        <p>
                          <strong className="text-[#8A6A5C]">Passing Year:</strong>{' '}
                          {profile.qualification.passingYear}
                        </p>
                        <p className="sm:col-span-2">
                          <strong className="text-[#8A6A5C]">University / Institute:</strong>{' '}
                          {profile.qualification.institutionName}
                        </p>
                      </div>
                      <div className="border-t border-[#EBD4C6]/70 pt-2.5">
                        <p className="inline-flex items-center gap-1.5 font-semibold text-[#3A2016]">
                          <Briefcase className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                          {profile.experience.experienceType === 'EXPERIENCED'
                            ? `Experienced (${profile.experience.totalYears} yrs)`
                            : 'Fresher Verification Officer'}
                        </p>
                        {profile.experience.previousOrganisation && (
                          <p className="mt-1">
                            <strong className="text-[#8A6A5C]">
                              Previous Organisation:
                            </strong>{' '}
                            {profile.experience.previousOrganisation}
                          </p>
                        )}
                        {profile.experience.relevantExperienceSummary && (
                          <p className="mt-1 leading-relaxed text-[#5E453B]">
                            {profile.experience.relevantExperienceSummary}
                          </p>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-[#8A6A5C]">
                      This officer account was provisioned directly by an HRIDAYA
                      Administrator. No self-registration credential form is attached.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Uploaded Documents */}
            <div>
              <button
                type="button"
                aria-expanded={openPanel === 'documents'}
                onClick={() => togglePanel('documents')}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#F6E8DF]/65"
              >
                <span className="flex items-center gap-3">
                  <FileText
                    className="h-5 w-5 shrink-0 text-[#B85F38]"
                    aria-hidden="true"
                  />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      Verification Certificates
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      Uploaded qualification and experience documents
                    </span>
                  </span>
                </span>
                {openPanel === 'documents' ? (
                  <ChevronDown className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                )}
              </button>

              {openPanel === 'documents' && (
                <div className="space-y-2.5 bg-[#F6E8DF]/60 px-5 pb-5 pt-3 text-xs text-[#2B1A12]">
                  {docError && (
                    <p role="alert" className="font-medium text-[#A8382A]">
                      {docError}
                    </p>
                  )}
                  {profile?.qualificationCertificate || profile?.experienceCertificate ? (
                    <div className="space-y-2">
                      {[
                        {
                          label: 'Qualification Certificate',
                          doc: profile.qualificationCertificate,
                        },
                        {
                          label: 'Experience Certificate',
                          doc: profile.experienceCertificate,
                        },
                      ]
                        .filter((entry) => Boolean(entry.doc))
                        .map(({ label, doc }) => {
                          if (!doc) return null;
                          return (
                            <div
                              key={doc.documentId}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-[#2B1A12]">{label}</p>
                                <p className="truncate text-[11px] text-[#8A6A5C]">
                                  {doc.originalName} · {formatBytes(doc.sizeBytes)}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={!doc.fileAvailable || openingDocId === doc.documentId}
                                onClick={() =>
                                  void handleViewDocument(doc.documentId, doc.originalName)
                                }
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1.5 text-[11px] font-semibold text-[#3A2016] hover:bg-[#F2D9C9] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                {openingDocId === doc.documentId
                                  ? 'Opening...'
                                  : doc.fileAvailable
                                    ? 'View Document'
                                    : 'Unavailable'}
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  ) : (
                    <p className="text-[#8A6A5C]">
                      No uploaded credential files on record for this account.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Notifications & Session Security */}
            <div>
              <button
                type="button"
                aria-expanded={openPanel === 'session'}
                onClick={() => togglePanel('session')}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#F6E8DF]/65"
              >
                <span className="flex items-center gap-3">
                  <ShieldCheck
                    className="h-5 w-5 shrink-0 text-[#B85F38]"
                    aria-hidden="true"
                  />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      Notifications &amp; Session Security
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      Live alerts status and active session verification
                    </span>
                  </span>
                </span>
                {openPanel === 'session' ? (
                  <ChevronDown className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                )}
              </button>

              {openPanel === 'session' && (
                <div className="space-y-3 bg-[#F6E8DF]/60 px-5 pb-5 pt-3 text-xs text-[#2B1A12]">
                  <div className="flex items-center justify-between rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#3A2016]">
                      <Bell className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                      Notification Engine Active
                    </span>
                    <span className="rounded-full bg-[#E9B68F]/45 px-2.5 py-0.5 text-[11px] font-bold text-[#3A2016]">
                      {unreadCount} unread
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#3A2016]">
                      <ClipboardCheck
                        className="h-4 w-4 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      Completed Reports Breakdown
                    </span>
                    <span className="text-[11px] font-medium text-[#8A6A5C]">
                      {stats.compliantReports} Compliant · {stats.issuesFoundReports}{' '}
                      Issues Found
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={verifyingSession}
                    onClick={() => void handleVerifySession()}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${verifyingSession ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    {verifyingSession ? 'Verifying Session...' : 'Verify Live Session'}
                  </button>

                  {sessionStatusMsg && (
                    <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--hridaya-success-icon)]">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {sessionStatusMsg}
                    </p>
                  )}
                  {authError && (
                    <p role="alert" className="font-medium text-[#A8382A]">
                      {authError}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <h2 className="font-display text-xl text-[#2B1A12]">Help &amp; Support</h2>
          <p className="mt-1 text-xs text-[#8A6A5C]">Contact HRIDAYA Admin about assignments, inspections, or your account.</p>
          <form onSubmit={handleSupportTicketSubmit} className="mt-4 grid gap-3">
            <label className="grid gap-1 text-xs font-semibold text-[#5E453B]">
              Category
              <select value={ticketCategory} onChange={(e) => setTicketCategory(e.target.value)} className="rounded-xl border border-[#EBD4C6] bg-white px-3 py-2 text-sm">
                <option>Inspection Assignments</option><option>Institution Verification</option><option>Account &amp; Profile</option><option>Technical Issue</option><option>Other</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#5E453B]">
              Subject
              <input required maxLength={120} value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} className="rounded-xl border border-[#EBD4C6] bg-white px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#5E453B]">
              Message
              <textarea required minLength={10} maxLength={2000} rows={4} value={ticketMessage} onChange={(e) => setTicketMessage(e.target.value)} className="rounded-xl border border-[#EBD4C6] bg-white px-3 py-2 text-sm" />
            </label>
            {ticketError && <p role="alert" className="text-xs text-[#A8382A]">{ticketError}</p>}
            {ticketSuccess && <p role="status" className="text-xs font-medium text-[var(--hridaya-success-icon)]">{ticketSuccess}</p>}
            <button disabled={ticketSubmitting} className="w-fit rounded-full bg-[#3A2016] px-5 py-2 text-xs font-semibold text-[#FCF4EE] disabled:opacity-60">{ticketSubmitting ? 'Sending…' : 'Send support request'}</button>
          </form>
          {tickets.length > 0 && <div className="mt-5 border-t border-[#EBD4C6] pt-4"><h3 className="text-xs font-bold text-[#3A2016]">Recent support requests</h3><ul className="mt-2 space-y-2">{tickets.slice(0, 5).map((ticket) => <li key={ticket.id} className="rounded-xl bg-[#F6E8DF] p-3 text-xs"><div className="flex justify-between gap-2"><strong>{ticket.subject}</strong><span>{ticket.status.replace('_', ' ')}</span></div><p className="mt-1 text-[#8A6A5C]">{ticket.category}</p>{ticket.adminNotes && <p className="mt-1">Admin response: {ticket.adminNotes}</p>}</li>)}</ul></div>}
        </section>

        {/* Logout placed cleanly inside the Field Officer Profile tab */}
        <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#2B1A12]">Sign Out</h3>
              <p className="text-xs text-[#8A6A5C]">
                End your Field Officer Portal session on this browser.
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[#3A2016] px-6 py-2.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>

        </section>
      </div>
    </OfficerShell>
  );
}
