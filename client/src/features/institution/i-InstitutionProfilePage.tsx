import { useState, type ReactNode } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  Bell,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  FileText,
  HelpCircle,
  Lock,
  LogOut,
  MapPin,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../context/AuthContext';
import { DocumentPreviewModal } from './i-DocumentPreviewModal';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import {
  formatDocumentSize,
  parseInstitutionServiceError,
  updateInstitutionProfile,
} from './i-institution.service';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import {
  DOCUMENT_CATEGORY_LABELS,
  type InstitutionDashboardData,
  type UploadedDocumentRecord,
} from './i-institution.types';

type ProfileMenuSectionId =
  | 'institution'
  | 'representative'
  | 'documents'
  | 'preferences'
  | 'security'
  | 'support';

export interface InstitutionProfileContentProps {
  dashboard: InstitutionDashboardData;
  isPreviewMode?: boolean;
  onPreviewBlockedAction?: (actionLabel: string) => void;
  onProfileUpdated?: () => Promise<void>;
}

export function InstitutionProfileContent({
  dashboard,
  isPreviewMode = false,
  onPreviewBlockedAction,
  onProfileUpdated,
}: InstitutionProfileContentProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { institution, stats } = dashboard;

  const [expandedSection, setExpandedSection] =
    useState<ProfileMenuSectionId | null>('institution');
  const [previewDoc, setPreviewDoc] = useState<UploadedDocumentRecord | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  const [profileSaveSuccess, setProfileSaveSuccess] = useState<string | null>(null);
  const [editValues, setEditValues] = useState({
    description: institution.description,
    contactEmail: institution.contactEmail,
    contactPhone: institution.contactPhone,
    residentCapacity:
      institution.residentCapacity !== null
        ? String(institution.residentCapacity)
        : '',
    representativeDesignation: institution.representative.designation,
    representativeContactPhone: institution.representative.contactPhone,
  });

  const openProfileEditor = () => {
    setEditValues({
      description: institution.description,
      contactEmail: institution.contactEmail,
      contactPhone: institution.contactPhone,
      residentCapacity:
        institution.residentCapacity !== null
          ? String(institution.residentCapacity)
          : '',
      representativeDesignation: institution.representative.designation,
      representativeContactPhone: institution.representative.contactPhone,
    });
    setProfileSaveError(null);
    setProfileSaveSuccess(null);
    setIsEditingProfile(true);
  };

  const handleSaveProfile = async () => {
    if (isPreviewMode) {
      onPreviewBlockedAction?.('Update Institution Profile');
      return;
    }

    const parsedCapacity = editValues.residentCapacity.trim()
      ? Number(editValues.residentCapacity)
      : undefined;

    if (
      parsedCapacity !== undefined &&
      (!Number.isInteger(parsedCapacity) || parsedCapacity < 1 || parsedCapacity > 10000)
    ) {
      setProfileSaveError('Resident capacity must be a whole number between 1 and 10,000.');
      return;
    }

    setIsSavingProfile(true);
    setProfileSaveError(null);
    setProfileSaveSuccess(null);

    try {
      await updateInstitutionProfile({
        description: editValues.description.trim(),
        contactEmail: editValues.contactEmail.trim(),
        contactPhone: editValues.contactPhone.trim(),
        ...(parsedCapacity !== undefined ? { residentCapacity: parsedCapacity } : {}),
        representativeDesignation: editValues.representativeDesignation.trim(),
        representativeContactPhone: editValues.representativeContactPhone.trim(),
      });
      setIsEditingProfile(false);
      setProfileSaveSuccess('Institution profile changes saved to MongoDB.');
      await onProfileUpdated?.();
    } catch (err) {
      const parsed = parseInstitutionServiceError(
        err,
        'Unable to save profile updates right now.'
      );
      if (parsed.status === 401) {
        logout();
        return;
      }
      setProfileSaveError(parsed.message);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const toggleSection = (section: ProfileMenuSectionId) => {
    setExpandedSection((prev) => (prev === section ? null : section));
  };

  const handleConfirmLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const menuRows: ReadonlyArray<{
    id: ProfileMenuSectionId;
    label: string;
    description: string;
    icon: typeof Building2;
    content: ReactNode;
  }> = [
    {
      id: 'institution',
      label: 'Institution Details',
      description: 'Organisation name, registration number, address and capacity.',
      icon: Building2,
      content: (
        <div className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5">
              <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                Registration &amp; Capacity
              </p>
              <p className="mt-1 text-sm font-semibold text-[#2B1A12]">
                {institution.institutionType === 'ORPHANAGE'
                  ? 'Orphanage'
                  : 'Old-Age Home'}
              </p>
              <p className="mt-0.5 text-[#8A6A5C]">
                Reg. No.: {institution.registrationNumber ?? 'Not recorded'}
                {institution.residentCapacity !== null
                  ? ` · ${institution.residentCapacity} residents`
                  : ''}
              </p>
              <p className="mt-0.5 text-[#8A6A5C]">
                {institution.contactEmail} · {institution.contactPhone}
              </p>
            </div>

            <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5">
              <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-[#8A6A5C]">
                <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                Verified Location
              </p>
              <p className="mt-1 text-sm font-medium text-[#2B1A12]">
                {institution.address.street}
              </p>
              <p className="mt-0.5 text-[#8A6A5C]">
                {institution.address.district}, {institution.address.state} –{' '}
                {institution.address.postalCode}, {institution.address.country}
              </p>
            </div>
          </div>

          {profileSaveSuccess && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[#B85F38]/40 bg-[#F2D9C9] px-3 py-2 text-xs font-medium text-[#3A2016]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <span>{profileSaveSuccess}</span>
            </div>
          )}

          {isEditingProfile && !isPreviewMode ? (
            <div className="space-y-3 rounded-xl border border-[#B85F38]/40 bg-[#FCF4EE] p-4">
              <div className="flex items-center justify-between">
                <p className="font-bold text-[#2B1A12]">Update Contact &amp; Care Details</p>
                <button
                  type="button"
                  disabled={isSavingProfile}
                  onClick={() => setIsEditingProfile(false)}
                  className="cursor-pointer font-semibold text-[#8A6A5C] hover:text-[#3A2016]"
                >
                  Cancel
                </button>
              </div>

              {profileSaveError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#A8382A]/35 bg-[#F9E3DF] px-3 py-2 text-[#8E2A1E]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{profileSaveError}</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-[#8A6A5C]">Institution Email</label>
                  <input
                    type="email"
                    value={editValues.contactEmail}
                    onChange={(e) =>
                      setEditValues((p) => ({ ...p, contactEmail: e.target.value }))
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/50 px-3 text-[#2B1A12]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#8A6A5C]">Institution Phone</label>
                  <input
                    type="tel"
                    value={editValues.contactPhone}
                    onChange={(e) =>
                      setEditValues((p) => ({ ...p, contactPhone: e.target.value }))
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/50 px-3 text-[#2B1A12]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#8A6A5C]">Resident Capacity</label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={editValues.residentCapacity}
                    onChange={(e) =>
                      setEditValues((p) => ({ ...p, residentCapacity: e.target.value }))
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/50 px-3 text-[#2B1A12]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#8A6A5C]">Representative Designation</label>
                  <input
                    type="text"
                    value={editValues.representativeDesignation}
                    onChange={(e) =>
                      setEditValues((p) => ({
                        ...p,
                        representativeDesignation: e.target.value,
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/50 px-3 text-[#2B1A12]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#8A6A5C]">Representative Phone</label>
                  <input
                    type="tel"
                    value={editValues.representativeContactPhone}
                    onChange={(e) =>
                      setEditValues((p) => ({
                        ...p,
                        representativeContactPhone: e.target.value,
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/50 px-3 text-[#2B1A12]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#8A6A5C]">Care Overview</label>
                  <textarea
                    rows={3}
                    value={editValues.description}
                    onChange={(e) =>
                      setEditValues((p) => ({ ...p, description: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/50 px-3 py-2 text-[#2B1A12]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  disabled={isSavingProfile}
                  onClick={() => void handleSaveProfile()}
                  className="min-h-[38px] px-5 py-1.5 text-xs"
                >
                  {isSavingProfile ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/70 px-3.5 py-2.5 text-[#6E5043]">
              <span>
                {isPreviewMode
                  ? 'Organization profile updates require approved institution status.'
                  : 'Legal registration number and verified address remain locked; operational contacts can be updated.'}
              </span>
              {isPreviewMode ? (
                <button
                  type="button"
                  onClick={() => onPreviewBlockedAction?.('Update Institution Profile')}
                  className="cursor-pointer rounded-full border border-[#B85F38]/40 bg-[#FCF4EE] px-3 py-1 font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                >
                  Edit Profile
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openProfileEditor}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#B85F38]/40 bg-[#FCF4EE] px-3 py-1 font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                >
                  <Edit3 className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
                  Edit Contact Details
                </button>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'representative',
      label: 'Representative Details',
      description: 'Representative name, designation, email and contact phone.',
      icon: UserCheck,
      content: (
        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5">
            <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
              Authorized Person
            </p>
            <p className="mt-1 text-sm font-semibold text-[#2B1A12]">
              {institution.representative.fullName}
            </p>
            <p className="mt-0.5 text-[#8A6A5C]">
              {institution.representative.designation}
            </p>
          </div>
          <div className="rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5">
            <p className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
              Contact Channels
            </p>
            <p className="mt-1 break-all font-medium text-[#2B1A12]">
              {institution.representative.email}
            </p>
            <p className="mt-0.5 text-[#8A6A5C]">
              {institution.representative.contactPhone}
            </p>
          </div>
        </div>
      ),
    },
    {
      id: 'documents',
      label: 'Documents',
      description: `View submitted verification documents (${institution.documents.length}).`,
      icon: FileText,
      content: (
        <div className="space-y-3 text-xs">
          {institution.documents.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-[#8A6A5C]">
              No verification documents attached to this institution record.
            </p>
          ) : (
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {institution.documents.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#2B1A12]">
                      {doc.originalFileName}
                    </p>
                    <p className="truncate text-[11px] text-[#8A6A5C]">
                      {DOCUMENT_CATEGORY_LABELS[doc.category].title} ·{' '}
                      {formatDocumentSize(doc.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-1 text-[11px] font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                  >
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    Preview
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-end">
            <Link
              to={INSTITUTION_ROUTES.PENDING}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-3.5 py-1.5 font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              View Verification Timeline
            </Link>
          </div>
        </div>
      ),
    },
    {
      id: 'preferences',
      label: 'Preferences & Notifications',
      description: 'Notification preferences and operational alerts.',
      icon: Bell,
      content: (
        <div className="flex items-start gap-2.5 rounded-xl border border-dashed border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-xs text-[#6E5043]">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]" aria-hidden="true" />
          <span>
            Custom email and push notification preferences are currently unavailable in
            this milestone. Operational alert controls will appear here once enabled on
            the platform.
          </span>
        </div>
      ),
    },
    {
      id: 'security',
      label: 'Security & Session',
      description: 'Account and session information.',
      icon: ShieldCheck,
      content: (
        <div className="space-y-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#8A6A5C]">Authenticated Account</span>
            <span className="font-semibold text-[#2B1A12]">
              {institution.representative.email}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#8A6A5C]">Account Role</span>
            <span className="font-semibold text-[#2B1A12]">
              INSTITUTION_REPRESENTATIVE
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#8A6A5C]">Verification Gate</span>
            <span className="font-semibold text-[#B85F38]">
              {institution.verificationStatus}
            </span>
          </div>
          <p className="border-t border-[#EBD4C6]/80 pt-2 text-[11px] text-[#8A6A5C]">
            Protected in-memory session active. Tokens and credentials are never
            exposed in client views.
          </p>
        </div>
      ),
    },
    {
      id: 'support',
      label: 'Help & Support',
      description: 'Available support information and onboarding guidance.',
      icon: HelpCircle,
      content: (
        <div className="space-y-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-xs text-[#6E5043]">
          <p className="leading-relaxed">
            Need help with physical verification scheduling, document access, or
            publishing institutional requirements?
          </p>
          <p className="font-semibold text-[#2B1A12]">
            Institution Support Desk: support@hridaya.org
          </p>
        </div>
      ),
    },
  ];

  const isApproved = institution.verificationStatus === 'APPROVED';

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Centred Profile Header */}
        <Card className="relative overflow-hidden px-6 py-8 text-center sm:px-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-14 -top-14 h-44 w-44 rounded-full bg-[#E9B68F]/25"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-14 -bottom-14 h-44 w-44 rounded-full bg-[#F2D9C9]/45"
          />

          <div className="relative flex flex-col items-center space-y-3.5">
            <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-[#3A2016] text-[#E9B68F] ring-4 ring-[#E9B68F]/70 shadow-[0_8px_24px_rgba(58,32,22,0.16)]">
              <Building2 className="h-10 w-10" aria-hidden="true" />
              <span
                title={`Status: ${institution.verificationStatus}`}
                className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#FCF4EE] bg-[#B85F38] text-[#FCF4EE]"
              >
                {isApproved ? (
                  <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Clock className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/35 bg-[#F2D9C9] px-3 py-0.5 text-[11px] font-semibold text-[#3A2016]">
                  {institution.institutionType === 'ORPHANAGE'
                    ? 'Orphanage'
                    : 'Old-Age Home'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-0.5 text-[11px] font-semibold text-[#3A2016]">
                  Status: {institution.verificationStatus}
                </span>
                {isPreviewMode && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#3A2016] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#E9B68F]">
                    PREVIEW
                  </span>
                )}
              </div>

              <h1 className="font-display text-3xl text-[#2B1A12] sm:text-4xl">
                {institution.name}
              </h1>
              <p className="text-xs font-medium text-[#8A6A5C] sm:text-sm">
                Managed by {institution.representative.fullName} ·{' '}
                {institution.representative.designation}
              </p>
            </div>
          </div>

          {/* Three Compact Summary Cards */}
          <div className="relative mt-7 grid grid-cols-3 gap-2.5 border-t border-[#EBD4C6] pt-6 sm:gap-4">
            <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-3 py-3.5 text-center">
              <p className="font-display text-2xl text-[#2B1A12] sm:text-3xl">
                {stats.activeRequests}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-[#8A6A5C] sm:text-xs">
                Requests
              </p>
              {isPreviewMode && (
                <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#B85F38]">
                  Awaiting Approval
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-3 py-3.5 text-center">
              <p className="font-display text-2xl text-[#2B1A12] sm:text-3xl">
                {stats.incomingContributions}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-[#8A6A5C] sm:text-xs">
                Contributions
              </p>
              {isPreviewMode && (
                <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#B85F38]">
                  Awaiting Approval
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-3 py-3.5 text-center">
              <p className="font-display text-2xl text-[#2B1A12] sm:text-3xl">
                {stats.fulfilledRequests}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-[#8A6A5C] sm:text-xs">
                Fulfilled Requests
              </p>
              {isPreviewMode && (
                <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#B85F38]">
                  Awaiting Approval
                </p>
              )}
            </div>
          </div>
        </Card>

        {/* Full-Width Clickable Profile Menu Rows */}
        <Card className="overflow-hidden p-0 sm:p-0">
          <div className="divide-y divide-[#EBD4C6]">
            {menuRows.map((row) => {
              const Icon = row.icon;
              const isOpen = expandedSection === row.id;
              return (
                <div key={row.id} className="transition-colors">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleSection(row.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[#F6E8DF]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#B85F38] sm:px-6"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-colors ${
                          isOpen
                            ? 'bg-[#3A2016] text-[#E9B68F]'
                            : 'bg-[#F2D9C9] text-[#B85F38]'
                        }`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#2B1A12]">{row.label}</p>
                        <p className="truncate text-xs text-[#8A6A5C]">
                          {row.description}
                        </p>
                      </div>
                    </div>

                    <ChevronRight
                      className={`h-4.5 w-4.5 shrink-0 text-[#8A6A5C] transition-transform duration-200 ${
                        isOpen ? 'rotate-90 text-[#B85F38]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#EBD4C6]/70 bg-[#F6E8DF]/45 px-5 py-4 sm:px-6">
                      {row.content}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        {/* Logout Section (Exclusively on Profile Page) */}
        <Card className="p-5 sm:p-6">
          {confirmLogoutOpen ? (
            <div className="space-y-3 text-center">
              <p className="text-sm font-bold text-[#2B1A12]">
                Log out of HRIDAYA?
              </p>
              <p className="text-xs text-[#8A6A5C]">
                {isPreviewMode
                  ? 'Confirming will end your real signed-in session and return to Login.'
                  : 'Your active institution session will be closed on this browser.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleConfirmLogout}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#3A2016] px-6 py-2.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Yes, Log Out
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmLogoutOpen(false)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-6 py-2.5 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                >
                  Stay Signed In
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(true)}
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-[#3A2016] bg-[#3A2016] px-6 py-3 text-sm font-semibold text-[#FCF4EE] shadow-[0_4px_14px_rgba(58,32,22,0.16)] transition-colors hover:bg-[#B85F38] hover:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              <LogOut className="h-4.5 w-4.5" aria-hidden="true" />
              <span>Log Out</span>
              {isPreviewMode && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FCF4EE]/15 px-2 py-0.5 text-[10px] font-semibold text-[#E9B68F]">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Real Session
                </span>
              )}
            </button>
          )}
        </Card>
      </div>

      <DocumentPreviewModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </>
  );
}

export function InstitutionProfilePage() {
  return (
    <InstitutionDashboardLayout>
      {({ dashboard, reload }) => (
        <InstitutionProfileContent dashboard={dashboard} onProfileUpdated={reload} />
      )}
    </InstitutionDashboardLayout>
  );
}
