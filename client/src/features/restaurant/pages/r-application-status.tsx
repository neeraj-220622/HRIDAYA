import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  HeartHandshake,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import {
  fetchMyRestaurantDocumentBlob,
  getMyRestaurantApplication,
  parseAuthServiceError,
  reuploadRestaurantDocument,
} from '../../../services/auth.service';
import type {
  RestaurantApplicationStatus,
  RestaurantApplicationSummary,
} from '../../../types/auth';
import { RestaurantBubbleBackground } from '../components/r-bubble-background';

type StageState = 'completed' | 'current' | 'attention' | 'rejected' | 'upcoming';

interface VerificationStage {
  number: number;
  title: string;
  shortTitle: string;
  description: string;
  milestoneText: string;
  state: StageState;
  pillText: string;
}

function formatSubmittedDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return 'Recently submitted';
  }
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getLiveStageNumber(status: RestaurantApplicationStatus): number {
  switch (status) {
    case 'SUBMITTED':
    case 'PENDING_REVIEW':
    case 'UNDER_REVIEW':
      return 2;
    case 'CORRECTION_REQUIRED':
    case 'REJECTED':
      return 3;
    case 'APPROVED':
      return 4;
    default:
      return 2;
  }
}

function buildVerificationStages(
  status: RestaurantApplicationStatus,
  submittedAt: string
): VerificationStage[] {
  const submittedDateLabel = formatSubmittedDate(submittedAt);
  const isReviewStageLive =
    status === 'SUBMITTED' || status === 'PENDING_REVIEW' || status === 'UNDER_REVIEW';

  const stage2State: StageState = isReviewStageLive ? 'current' : 'completed';
  const stage3State: StageState =
    status === 'CORRECTION_REQUIRED'
      ? 'attention'
      : status === 'REJECTED'
        ? 'rejected'
        : status === 'APPROVED'
          ? 'completed'
          : 'upcoming';
  const stage4State: StageState = status === 'APPROVED' ? 'completed' : 'upcoming';

  return [
    {
      number: 1,
      title: 'Application Submitted',
      shortTitle: 'Application Submitted',
      description:
        'Restaurant registration details and required verification documents have been received.',
      milestoneText: `Recorded: ${submittedDateLabel}`,
      state: 'completed',
      pillText: 'Completed',
    },
    {
      number: 2,
      title: 'Admin Document Review',
      shortTitle: 'Admin Document Review',
      description:
        'HRIDAYA admin is reviewing your FSSAI certificate, owner identity proof and restaurant information.',
      milestoneText:
        status === 'UNDER_REVIEW'
          ? 'Review currently in progress'
          : isReviewStageLive
            ? 'Awaiting admin review assignment'
            : 'Document review completed',
      state: stage2State,
      pillText:
        status === 'UNDER_REVIEW'
          ? 'In Progress'
          : isReviewStageLive
            ? 'In Progress'
            : 'Completed',
    },
    {
      number: 3,
      title: 'Verification Decision',
      shortTitle: 'Verification Decision',
      description:
        status === 'CORRECTION_REQUIRED'
          ? 'The admin team has requested corrections to your application before approval.'
          : status === 'REJECTED'
            ? 'Your application was not approved. Review the rejection reason in the left panel.'
            : 'The Admin team will approve the application, request corrections or reject it with a reason.',
      milestoneText:
        status === 'CORRECTION_REQUIRED'
          ? 'Corrections requested by admin'
          : status === 'REJECTED'
            ? 'Application rejected'
            : 'Awaiting verification decision',
      state: stage3State,
      pillText:
        status === 'CORRECTION_REQUIRED'
          ? 'Action Needed'
          : status === 'REJECTED'
            ? 'Rejected'
            : status === 'APPROVED'
              ? 'Completed'
              : 'Upcoming',
    },
    {
      number: 4,
      title: 'Dashboard Access',
      shortTitle: 'Dashboard Access',
      description:
        'After approval, the Restaurant dashboard and eligible donation features become available.',
      milestoneText:
        status === 'APPROVED'
          ? 'Dashboard unlocked'
          : status === 'REJECTED'
            ? 'Unavailable for rejected applications'
            : 'Unlocks upon approval',
      state: stage4State,
      pillText: status === 'APPROVED' ? 'Unlocked' : 'Upcoming',
    },
  ];
}

export function RestaurantApplicationStatusPage() {
  const navigate = useNavigate();
  const { user, logout, markRestaurantApplicationSubmitted } = useAuth();

  const [application, setApplication] =
    useState<RestaurantApplicationSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [docFeedback, setDocFeedback] = useState<string | null>(null);
  const [reuploadingDocId, setReuploadingDocId] = useState<string | null>(null);
  const [selectedStage, setSelectedStage] = useState<number>(2);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const isAnimatingRef = useRef(false);
  const animationTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (animationTimerRef.current !== null) {
        window.clearTimeout(animationTimerRef.current);
      }
    };
  }, []);

  const handleSelectStage = (targetStage: number) => {
    if (targetStage === selectedStage || isAnimatingRef.current) {
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReducedMotion) {
      isAnimatingRef.current = true;
      if (animationTimerRef.current !== null) {
        window.clearTimeout(animationTimerRef.current);
      }
      animationTimerRef.current = window.setTimeout(() => {
        isAnimatingRef.current = false;
      }, 380);
    }

    setSelectedStage(targetStage);
  };

  const loadApplication = async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const result = await getMyRestaurantApplication();
      setApplication(result);
      if (result?.applicationStatus) {
        markRestaurantApplicationSubmitted(result.applicationStatus);
        setSelectedStage(getLiveStageNumber(result.applicationStatus));
      }
    } catch (err) {
      const parsed = parseAuthServiceError(
        err,
        'Unable to load restaurant application status.'
      );
      setError(parsed.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadApplication(false);
  }, []);

  const handleViewDocument = async (documentId: string) => {
    setDocFeedback(null);
    try {
      const blob = await fetchMyRestaurantDocumentBlob(documentId);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      const parsed = parseAuthServiceError(
        err,
        'Unable to open this verification document.'
      );
      setDocFeedback(parsed.message);
    }
  };

  const handleReuploadFile = async (
    documentId: string,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setReuploadingDocId(documentId);
    setDocFeedback(null);
    try {
      const updated = await reuploadRestaurantDocument(documentId, file);
      setApplication(updated);
      setDocFeedback(`Uploaded "${file.name}" into shared storage.`);
    } catch (err) {
      const parsed = parseAuthServiceError(
        err,
        'Unable to upload replacement document.'
      );
      setDocFeedback(parsed.message);
    } finally {
      setReuploadingDocId(null);
    }
  };

  if (!loading && !error && !application) {
    return <Navigate to="/restaurant/onboarding" replace />;
  }

  if (!loading && application?.applicationStatus === 'APPROVED') {
    return <Navigate to="/restaurant" replace />;
  }

  const status: RestaurantApplicationStatus =
    application?.applicationStatus ?? 'SUBMITTED';
  const liveStageNumber = getLiveStageNumber(status);
  const stages = application
    ? buildVerificationStages(status, application.submittedAt)
    : [];
  const activeStage =
    stages.find((s) => s.number === selectedStage) ?? stages[1] ?? stages[0];
  const stageCount = stages.length || 4;
  const activeIndex = activeStage ? activeStage.number - 1 : 1;
  const prevStageNumber = ((activeIndex - 1 + stageCount) % stageCount) + 1;
  const nextStageNumber = ((activeIndex + 1) % stageCount) + 1;

  const timelineProgressPercent =
    liveStageNumber <= 1 ? 0 : Math.min(100, ((liveStageNumber - 1) / 3) * 100);

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#F6E8DF] text-[#2B1A12]">
      <RestaurantBubbleBackground />

      {/* Reference-matched Sticky Header */}
      <header className="sticky top-0 z-20 border-b border-[#EBD4C6] bg-[#FCF4EE]/92 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1220px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E9B68F] text-[#3A2016]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-lg tracking-[0.06em] text-[#3A2016]">
                HRIDAYA
              </span>
              <span className="block text-[11px] font-medium text-[#8A6A5C]">
                Verification Status
              </span>
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {user?.name && (
              <span className="hidden rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-xs font-semibold text-[#3A2016] sm:inline-flex">
                {user.name}
              </span>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F6E8DF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Home</span>
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1220px] flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:py-8">
        {loading ? (
          <div className="mx-auto w-full max-w-lg rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center shadow-[0_6px_24px_rgba(58,32,22,0.08)]">
            <Clock className="mx-auto h-8 w-8 text-[#B85F38]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[#8A6A5C]">
              Checking your restaurant application status...
            </p>
          </div>
        ) : error && !application ? (
          <div className="mx-auto w-full max-w-lg space-y-4 rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center shadow-[0_6px_24px_rgba(58,32,22,0.08)]">
            <AlertTriangle className="mx-auto h-8 w-8 text-[#A8382A]" aria-hidden="true" />
            <p className="text-sm font-medium text-[#A8382A]">{error}</p>
            <button
              type="button"
              onClick={() => void loadApplication(false)}
              className="inline-flex items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          application &&
          activeStage && (
            <div className="space-y-5">
              {error && (
                <div
                  role="alert"
                  className="rounded-2xl border border-[#A8382A]/35 bg-[#FCF4EE]/95 px-4 py-3 text-xs font-medium text-[#A8382A]"
                >
                  {error}
                </div>
              )}

              {/* Reference Two-Column Layout (40% Left / 60% Right) */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
                {/* LEFT CARD — Application Information + Submitted Documents */}
                <section className="flex flex-col rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_24px_rgba(58,32,22,0.08)] backdrop-blur-[2px] lg:col-span-5">
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
                        status === 'REJECTED'
                          ? 'border-[#A8382A]/35 bg-[#A8382A]/10 text-[#A8382A]'
                          : status === 'CORRECTION_REQUIRED'
                            ? 'border-[#B85F38]/45 bg-[#E9B68F]/45 text-[#8F4322]'
                            : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8F4322]'
                      }`}
                    >
                      {status === 'REJECTED' ? (
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : status === 'CORRECTION_REQUIRED' ? (
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>Status: {status.replace(/_/g, ' ')}</span>
                    </span>

                    <button
                      type="button"
                      disabled={refreshing}
                      onClick={() => void loadApplication(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#D9C0B0] bg-[#FCF4EE] px-4 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#F6E8DF] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
                    </button>
                  </div>

                  <h1 className="mt-3 font-display text-2xl leading-tight text-[#2B1A12] sm:text-[28px]">
                    {application.restaurantName}
                  </h1>

                  {/* Inset Information Panel */}
                  <div className="mt-4 divide-y divide-[#EBD4C6]/80 rounded-[20px] border border-[#EBD4C6] bg-[#F6E8DF]/70 px-4 py-1.5 text-xs">
                    <div className="flex items-start gap-3 py-3">
                      <Building2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#8A6A5C]">
                          Restaurant &amp; Registration
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-[#2B1A12]">
                          {application.businessType}
                        </p>
                        <p className="mt-0.5 break-all text-[11px] text-[#8A6A5C]">
                          Ref: {application.id} • Submitted{' '}
                          {formatSubmittedDate(application.submittedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 py-3">
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#8A6A5C]">
                          Registered Location
                        </p>
                        <p className="mt-0.5 font-semibold text-[#2B1A12]">
                          {application.city}, {application.state} – {application.pinCode}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 py-3">
                      <UserCheck
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#8A6A5C]">
                          Representative
                        </p>
                        <p className="mt-0.5 font-semibold text-[#2B1A12]">
                          {user?.name || 'Restaurant Representative'}
                        </p>
                        {user?.email && (
                          <p className="mt-0.5 truncate text-[11px] text-[#8A6A5C]">
                            {user.email}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-start gap-3 py-3">
                      <ShieldCheck
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      <p className="leading-relaxed text-[#5F4336]">
                        {status === 'CORRECTION_REQUIRED' ? (
                          <>
                            <span className="font-bold text-[#B85F38]">
                              Admin Feedback:{' '}
                            </span>
                            {application.correctionMessage ||
                              'Please contact HRIDAYA admin support to update your submission.'}
                          </>
                        ) : status === 'REJECTED' ? (
                          <>
                            <span className="font-bold text-[#A8382A]">
                              Rejection Reason:{' '}
                            </span>
                            {application.rejectionReason ||
                              'Application did not meet verification requirements.'}
                          </>
                        ) : (
                          <>
                            Your restaurant application is awaiting Admin review.
                            Dashboard access remains locked until status reaches{' '}
                            <span className="font-bold text-[#B85F38]">APPROVED.</span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Submitted Documents Section (Internal Scroll Area) */}
                  <div className="mt-5 flex flex-1 flex-col">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#3A2016]">
                        Submitted Documents (2)
                      </h2>
                      <span className="text-[11px] font-medium text-[#8A6A5C]">
                        Scroll to view
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-2 pr-1">
                      {(application.documents && application.documents.length > 0
                        ? application.documents
                        : [
                            {
                              documentId: 'fssai',
                              category: 'FSSAI_CERTIFICATE' as const,
                              originalName: 'FSSAI Certificate',
                              mimeType: 'application/pdf',
                              sizeBytes: 0,
                              fileAvailable: true,
                            },
                            {
                              documentId: 'identity',
                              category: 'OWNER_IDENTITY_PROOF' as const,
                              originalName: 'Owner Identity Proof',
                              mimeType: 'image/png',
                              sizeBytes: 0,
                              fileAvailable: true,
                            },
                          ]
                      ).map((doc) => {
                        const isFssai = doc.category === 'FSSAI_CERTIFICATE';
                        const hasRealId = doc.documentId.startsWith('doc_');
                        const isBusy = reuploadingDocId === doc.documentId;
                        return (
                          <div
                            key={doc.documentId}
                            className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 px-3.5 py-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FCF4EE] text-[#B85F38]">
                                {isFssai ? (
                                  <FileText className="h-4 w-4" aria-hidden="true" />
                                ) : (
                                  <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[#2B1A12]">
                                  {isFssai ? 'FSSAI Certificate' : 'Owner Identity Proof'}
                                </p>
                                <p className="truncate text-[11px] text-[#8A6A5C]">
                                  {doc.originalName}
                                  {isFssai ? ` • ${application.fssaiNumber}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {hasRealId && doc.fileAvailable && (
                                <button
                                  type="button"
                                  onClick={() => void handleViewDocument(doc.documentId)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-1 text-[10px] font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
                                >
                                  <Eye className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
                                  View
                                </button>
                              )}

                              {hasRealId && (
                                <>
                                  <input
                                    ref={(el) => {
                                      fileInputRefs.current[doc.documentId] = el;
                                    }}
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png"
                                    className="hidden"
                                    onChange={(e) =>
                                      void handleReuploadFile(doc.documentId, e)
                                    }
                                  />
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      fileInputRefs.current[doc.documentId]?.click()
                                    }
                                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                                      doc.fileAvailable
                                        ? 'border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] hover:bg-[#F2D9C9]'
                                        : 'border-[#A8382A]/40 bg-[#A8382A]/10 text-[#A8382A] hover:bg-[#A8382A]/15'
                                    }`}
                                  >
                                    <Upload className="h-3 w-3" aria-hidden="true" />
                                    {isBusy
                                      ? 'Uploading...'
                                      : doc.fileAvailable
                                        ? 'Replace'
                                        : 'Missing — Re-upload'}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {docFeedback && (
                      <p className="mt-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-[11px] font-medium text-[#3A2016]">
                        {docFeedback}
                      </p>
                    )}
                  </div>
                </section>

                {/* RIGHT CARD — Verification Stage Selector + Horizontal Timeline */}
                <section className="flex flex-col justify-between rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_24px_rgba(58,32,22,0.08)] backdrop-blur-[2px] lg:col-span-7">
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#B85F38]">
                          Restaurant Verification Journey
                        </p>
                        <h2 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-[28px]">
                          Four-Stage Verification Journey
                        </h2>
                      </div>
                      <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016]">
                        Stage {activeStage.number} of 4
                      </span>
                    </div>

                    {/* Central Circular 3-Card Stage Carousel */}
                    <div className="mt-5 py-2">
                      <div className="relative h-[296px] w-full overflow-visible sm:h-[320px]">
                        {stages.map((stage, index) => {
                          let diff = (index - activeIndex + stageCount) % stageCount;
                          if (diff > stageCount / 2) {
                            diff -= stageCount;
                          }

                          const isCenter = diff === 0;
                          const isLeft = diff === -1;
                          const isRight = diff === 1;
                          const isSide = isLeft || isRight;

                          const translateX = isCenter
                            ? '0%'
                            : isLeft
                              ? '-72%'
                              : isRight
                                ? '72%'
                                : '0%';
                          const scale = isCenter ? 1 : isSide ? 0.84 : 0.72;

                          return (
                            <button
                              key={stage.number}
                              type="button"
                              aria-current={isCenter ? 'step' : undefined}
                              aria-hidden={!isCenter && !isSide}
                              tabIndex={isCenter || isSide ? 0 : -1}
                              onClick={() => {
                                if (isSide) {
                                  handleSelectStage(stage.number);
                                }
                              }}
                              style={{
                                transform: `translate(-50%, -50%) translateX(${translateX}) scale(${scale})`,
                              }}
                              className={`absolute left-1/2 top-1/2 flex min-h-[250px] flex-col justify-between text-left transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] sm:min-h-[268px] ${
                                isCenter
                                  ? 'z-30 w-[86%] cursor-default rounded-[24px] border-2 border-[#B85F38] bg-gradient-to-b from-[#FCF4EE] to-[#F6E8DF] p-5 opacity-100 shadow-[0_14px_34px_rgba(184,95,56,0.22),0_4px_14px_rgba(58,32,22,0.08)] sm:w-[74%] sm:p-6 md:w-[48%]'
                                  : isSide
                                    ? 'z-20 w-[86%] cursor-pointer rounded-[20px] border border-[#EBD4C6] bg-[#FCF4EE]/92 p-4 opacity-0 pointer-events-none shadow-[0_4px_14px_rgba(58,32,22,0.06)] hover:opacity-100 sm:w-[74%] md:pointer-events-auto md:w-[44%] md:opacity-85'
                                    : 'pointer-events-none z-10 w-[86%] rounded-[20px] border border-[#EBD4C6] bg-[#FCF4EE]/80 p-4 opacity-0 sm:w-[74%] md:w-[44%]'
                              }`}
                            >
                              <div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span
                                    className={`flex items-center justify-center rounded-full ${
                                      isCenter ? 'h-9 w-9' : 'h-8 w-8'
                                    } ${
                                      stage.state === 'rejected'
                                        ? 'bg-[#A8382A] text-[#FCF4EE]'
                                        : stage.state === 'completed'
                                          ? 'bg-[#3A2016] text-[#FCF4EE]'
                                          : stage.state === 'current'
                                            ? 'bg-[#B85F38] text-[#FCF4EE]'
                                            : 'border border-[#D9C0B0] bg-[#FCF4EE] text-[#8A6A5C]'
                                    }`}
                                  >
                                    {stage.state === 'completed' ? (
                                      <Check className="h-4 w-4" aria-hidden="true" />
                                    ) : stage.state === 'rejected' ? (
                                      <XCircle className="h-4 w-4" aria-hidden="true" />
                                    ) : (
                                      <Clock className="h-4 w-4" aria-hidden="true" />
                                    )}
                                  </span>

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {isCenter && stage.number === liveStageNumber && (
                                      <span className="rounded-full bg-[#3A2016] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#FCF4EE]">
                                        Live Stage
                                      </span>
                                    )}
                                    <span
                                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                        stage.state === 'rejected'
                                          ? 'bg-[#A8382A]/15 text-[#A8382A]'
                                          : stage.state === 'completed'
                                            ? 'bg-[#3A2016]/12 text-[#3A2016]'
                                            : stage.state === 'current' || stage.state === 'attention'
                                              ? 'bg-[#E9B68F]/60 text-[#8F4322]'
                                              : 'border border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C]'
                                      }`}
                                    >
                                      {stage.pillText}
                                    </span>
                                  </div>
                                </div>

                                <p className="mt-3.5 text-[11px] font-bold uppercase tracking-wider text-[#B85F38]">
                                  Stage {stage.number} of 4
                                </p>
                                <h3
                                  className={`mt-1 font-display leading-snug text-[#2B1A12] ${
                                    isCenter ? 'text-2xl' : 'text-lg'
                                  }`}
                                >
                                  {stage.title}
                                </h3>
                                <p
                                  className={`mt-2 leading-relaxed text-[#5F4336] ${
                                    isCenter ? 'text-xs sm:text-sm' : 'line-clamp-3 text-xs'
                                  }`}
                                >
                                  {stage.description}
                                </p>
                              </div>

                              <p className="mt-4 truncate border-t border-[#EBD4C6] pt-3 text-xs font-medium text-[#8A6A5C]">
                                {stage.milestoneText}
                              </p>
                            </button>
                          );
                        })}

                        {/* Mobile Prev/Next Controls */}
                        <button
                          type="button"
                          aria-label="Previous stage"
                          onClick={() => handleSelectStage(prevStageNumber)}
                          className="absolute left-1 top-1/2 z-40 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE]/90 text-[#3A2016] shadow-sm transition-colors hover:bg-[#F6E8DF] md:hidden"
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label="Next stage"
                          onClick={() => handleSelectStage(nextStageNumber)}
                          className="absolute right-1 top-1/2 z-40 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE]/90 text-[#3A2016] shadow-sm transition-colors hover:bg-[#F6E8DF] md:hidden"
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Horizontal 4-Stage Progress Timeline */}
                  <div className="mt-6 overflow-x-auto pb-1">
                    <div className="relative min-w-[460px] px-2 pt-1">
                      <div
                        aria-hidden="true"
                        className="absolute left-[12.5%] right-[12.5%] top-[21px] h-0.5 bg-[#EBD4C6]"
                      >
                        <div
                          className="h-full bg-[#B85F38] transition-all duration-300"
                          style={{ width: `${timelineProgressPercent}%` }}
                        />
                      </div>

                      <div className="relative z-10 grid grid-cols-4 gap-2">
                        {stages.map((stage) => {
                          const isSelected = stage.number === activeStage.number;
                          const isLive = stage.number === liveStageNumber;
                          const circleClass =
                            stage.state === 'completed'
                              ? 'bg-[#B85F38] text-[#FCF4EE] border-[#B85F38]'
                              : stage.state === 'rejected'
                                ? 'bg-[#A8382A] text-[#FCF4EE] border-[#A8382A]'
                                : isLive
                                  ? 'bg-[#3A2016] text-[#FCF4EE] border-[#3A2016] ring-4 ring-[#E9B68F]/75'
                                  : isSelected
                                    ? 'bg-[#FCF4EE] text-[#B85F38] border-2 border-[#B85F38]'
                                    : 'bg-[#FCF4EE] text-[#8A6A5C] border border-[#D9C0B0]';

                          return (
                            <button
                              key={stage.number}
                              type="button"
                              onClick={() => handleSelectStage(stage.number)}
                              className="group flex flex-col items-center text-center focus-visible:outline-none"
                            >
                              <span
                                className={`flex h-9 w-9 items-center justify-center rounded-full border text-xs font-bold transition-transform group-hover:scale-105 ${circleClass}`}
                              >
                                {stage.state === 'completed' ? (
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                ) : (
                                  stage.number
                                )}
                              </span>
                              <span
                                className={`mt-2 text-[11px] leading-tight ${
                                  isSelected || isLive
                                    ? 'font-bold text-[#2B1A12]'
                                    : 'font-medium text-[#8A6A5C]'
                                }`}
                              >
                                {stage.shortTitle}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )
        )}
      </main>
    </div>
  );
}
