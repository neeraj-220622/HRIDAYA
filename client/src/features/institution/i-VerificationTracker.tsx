import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  Clock,
  FileCheck2,
  MapPin,
  RotateCcw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import type {
  InstitutionApplication,
  VisitStatus,
} from './i-institution.types';
import './i-verification-carousel.css';

type StageVisualState = 'completed' | 'current' | 'action_required' | 'upcoming';

interface TrackerStage {
  id: number;
  title: string;
  shortTitle: string;
  state: StageVisualState;
  statusLabel: string;
  dateLabel: string | null;
  detail: string;
}

const STATE_STYLES: Record<
  StageVisualState,
  { badgeClass: string; nodeClass: string }
> = {
  completed: {
    badgeClass: 'border-[#3A2016]/20 bg-[#3A2016] text-[#FCF4EE]',
    nodeClass: 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]',
  },
  current: {
    badgeClass: 'border-[#B85F38]/35 bg-[#F2D9C9] text-[#B85F38]',
    nodeClass: 'border-[#B85F38] bg-[#B85F38] text-[#FCF4EE] ring-4 ring-[#F2D9C9]',
  },
  action_required: {
    badgeClass: 'border-[#A8382A]/35 bg-[#A8382A]/12 text-[#A8382A]',
    nodeClass: 'border-[#A8382A] bg-[#A8382A] text-[#FCF4EE] ring-4 ring-[#A8382A]/15',
  },
  upcoming: {
    badgeClass: 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C]',
    nodeClass: 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C]',
  },
};

const VISIT_STATUS_LABELS: Record<VisitStatus, string> = {
  NOT_SCHEDULED: 'Not Scheduled',
  SCHEDULED: 'Scheduled',
  RESCHEDULED: 'Rescheduled',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

function formatDate(isoValue: string | null | undefined): string | null {
  if (!isoValue) {
    return null;
  }
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function buildVerificationStages(
  application: InstitutionApplication
): TrackerStage[] {
  const tracking = application.verificationTracking;
  const status = application.verificationStatus;
  const isRejected = status === 'REJECTED';
  const isApproved = status === 'APPROVED';

  const submittedDate = formatDate(application.submittedAt ?? application.createdAt);
  const hasOfficer = Boolean(tracking.assignedOfficerName || tracking.assignedAt);
  const assignedDate = formatDate(tracking.assignedAt);
  const isVisitCompleted = tracking.visitStatus === 'COMPLETED';
  const isVisitScheduled =
    tracking.visitStatus === 'SCHEDULED' ||
    tracking.visitStatus === 'RESCHEDULED';
  const isVisitCancelled = tracking.visitStatus === 'CANCELLED';
  const visitDate = formatDate(
    tracking.visitCompletedAt ?? tracking.appointmentDate
  );
  const reportDate = formatDate(tracking.inspectionReportSubmittedAt);
  const decisionDate = formatDate(tracking.decidedAt);

  const stage1: TrackerStage = {
    id: 1,
    title: 'Application Submitted',
    shortTitle: 'Submitted',
    state: 'completed',
    statusLabel: 'Completed',
    dateLabel: submittedDate,
    detail: `Onboarding application and ${application.documents.length} verification document(s) received.`,
  };

  let stage2: TrackerStage;
  if (hasOfficer) {
    stage2 = {
      id: 2,
      title: 'Field Officer Assigned',
      shortTitle: 'Officer',
      state: 'completed',
      statusLabel: 'Completed',
      dateLabel: assignedDate,
      detail: tracking.assignedOfficerName
        ? `Assigned field verification officer: ${tracking.assignedOfficerName}.`
        : 'A verification officer has been assigned to your institution.',
    };
  } else if (isRejected) {
    stage2 = {
      id: 2,
      title: 'Field Officer Assigned',
      shortTitle: 'Officer',
      state: 'upcoming',
      statusLabel: 'Closed',
      dateLabel: null,
      detail: 'Application decision was recorded prior to field officer assignment.',
    };
  } else {
    stage2 = {
      id: 2,
      title: 'Field Officer Assigned',
      shortTitle: 'Officer',
      state: 'current',
      statusLabel: 'In Progress',
      dateLabel: null,
      detail: 'Awaiting field verification officer assignment from the HRIDAYA verification team.',
    };
  }

  let stage3: TrackerStage;
  if (isVisitCompleted) {
    stage3 = {
      id: 3,
      title: 'Physical Verification Visit',
      shortTitle: 'Visit',
      state: 'completed',
      statusLabel: 'Completed',
      dateLabel: visitDate,
      detail: 'On-site physical verification visit has been completed.',
    };
  } else if (isVisitScheduled && !isRejected) {
    stage3 = {
      id: 3,
      title: 'Physical Verification Visit',
      shortTitle: 'Visit',
      state: 'action_required',
      statusLabel:
        tracking.visitStatus === 'RESCHEDULED'
          ? 'Rescheduled'
          : 'Visit Scheduled',
      dateLabel: formatDate(tracking.appointmentDate),
      detail: tracking.appointmentTime
        ? `Confirmed appointment at ${tracking.appointmentTime}. Keep original documents ready.`
        : 'Physical verification visit scheduled. See confirmed appointment card below.',
    };
  } else if (isVisitCancelled) {
    stage3 = {
      id: 3,
      title: 'Physical Verification Visit',
      shortTitle: 'Visit',
      state: 'action_required',
      statusLabel: 'Reschedule Needed',
      dateLabel: null,
      detail: 'The previously scheduled visit was cancelled and awaits rescheduling.',
    };
  } else if (hasOfficer && !isRejected) {
    stage3 = {
      id: 3,
      title: 'Physical Verification Visit',
      shortTitle: 'Visit',
      state: 'current',
      statusLabel: 'Awaiting Schedule',
      dateLabel: null,
      detail: 'Field officer assigned; awaiting confirmed visit date and time.',
    };
  } else {
    stage3 = {
      id: 3,
      title: 'Physical Verification Visit',
      shortTitle: 'Visit',
      state: 'upcoming',
      statusLabel: isRejected ? 'Closed' : 'Upcoming',
      dateLabel: null,
      detail: isRejected
        ? 'Physical visit was not completed prior to administrative decision.'
        : 'Physical inspection will be coordinated after a field officer is assigned.',
    };
  }

  let stage4: TrackerStage;
  if (tracking.inspectionReportSubmitted) {
    stage4 = {
      id: 4,
      title: 'Inspection Report Submitted',
      shortTitle: 'Report',
      state: 'completed',
      statusLabel: 'Completed',
      dateLabel: reportDate,
      detail: 'Field inspection findings have been submitted for final administrative review.',
    };
  } else if (isVisitCompleted && !isRejected && !isApproved) {
    stage4 = {
      id: 4,
      title: 'Inspection Report Submitted',
      shortTitle: 'Report',
      state: 'current',
      statusLabel: 'In Progress',
      dateLabel: null,
      detail: 'Physical visit completed; awaiting submission of the inspection report.',
    };
  } else {
    stage4 = {
      id: 4,
      title: 'Inspection Report Submitted',
      shortTitle: 'Report',
      state: 'upcoming',
      statusLabel: isRejected ? 'Closed' : 'Upcoming',
      dateLabel: null,
      detail: 'Report will be filed once the physical verification visit concludes.',
    };
  }

  let stage5: TrackerStage;
  if (isApproved) {
    stage5 = {
      id: 5,
      title: 'Final Administrative Decision',
      shortTitle: 'Decision',
      state: 'completed',
      statusLabel: 'Approved',
      dateLabel: decisionDate,
      detail:
        'Your institution has been approved. Public needs management and surplus-food matching are unlocked.',
    };
  } else if (isRejected) {
    stage5 = {
      id: 5,
      title: 'Final Administrative Decision',
      shortTitle: 'Decision',
      state: 'action_required',
      statusLabel: 'Rejected',
      dateLabel: decisionDate,
      detail:
        application.rejectionReason ??
        'Your application was not approved in this verification cycle. Review decision details below.',
    };
  } else if (tracking.inspectionReportSubmitted) {
    stage5 = {
      id: 5,
      title: 'Final Administrative Decision',
      shortTitle: 'Decision',
      state: 'current',
      statusLabel: 'Under Final Review',
      dateLabel: null,
      detail: 'Inspection report received; awaiting final administrative approval decision.',
    };
  } else {
    stage5 = {
      id: 5,
      title: 'Final Administrative Decision',
      shortTitle: 'Decision',
      state: 'upcoming',
      statusLabel: 'Upcoming',
      dateLabel: null,
      detail: 'Final approval will be recorded after inspection review.',
    };
  }

  return [stage1, stage2, stage3, stage4, stage5];
}

function resolveCurrentBackendStageIndex(stages: TrackerStage[]): number {
  const activeIdx = stages.findIndex(
    (stage) => stage.state === 'current' || stage.state === 'action_required'
  );
  if (activeIdx !== -1) {
    return activeIdx;
  }
  return stages.length - 1;
}

function getCarouselSlot(
  cardIndex: number,
  selectedIndex: number
): 'prev' | 'center' | 'next' | 'far-left' | 'far-right' {
  const diff = cardIndex - selectedIndex;
  if (diff === 0) return 'center';
  if (diff === -1) return 'prev';
  if (diff === 1) return 'next';
  return diff < -1 ? 'far-left' : 'far-right';
}

export interface VerificationTrackerProps {
  application: InstitutionApplication;
}

export function VerificationTracker({ application }: VerificationTrackerProps) {
  const stages = buildVerificationStages(application);
  const currentStageIndex = resolveCurrentBackendStageIndex(stages);
  const [selectedIndex, setSelectedIndex] = useState<number>(currentStageIndex);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    setSelectedIndex(currentStageIndex);
  }, [application.id, currentStageIndex]);

  const tracking = application.verificationTracking;
  const isUnscheduled =
    tracking.visitStatus === 'NOT_SCHEDULED' &&
    !tracking.appointmentDate &&
    !tracking.appointmentTime;
  const formattedAppointmentDate = formatDate(tracking.appointmentDate);

  const handlePrev = () => {
    setSelectedIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNext = () => {
    setSelectedIndex((prev) => Math.min(stages.length - 1, prev + 1));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      handlePrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      handleNext();
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    pointerStartRef.current = { x: event.clientX, y: event.clientY };
    suppressClickRef.current = false;
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) {
      return;
    }

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;

    if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY)) {
      suppressClickRef.current = true;
      if (deltaX < 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
  };

  const handlePointerCancel = () => {
    pointerStartRef.current = null;
  };

  const isViewingNonCurrent = selectedIndex !== currentStageIndex;

  return (
    <div className="space-y-5">
      {/* Horizontal 3D Three-Card Verification Selector */}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBD4C6] pb-3.5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
              Verification Stage Selector
            </p>
            <h2 className="mt-0.5 font-display text-xl text-[#2B1A12] sm:text-2xl">
              Five-Stage Verification Journey
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isViewingNonCurrent && (
              <button
                type="button"
                onClick={() => setSelectedIndex(currentStageIndex)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#B85F38]/40 bg-[#F2D9C9]/70 px-3 py-1 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#E9B68F]/70"
              >
                <RotateCcw className="h-3 w-3 text-[#B85F38]" aria-hidden="true" />
                Return to Current Stage
              </button>
            )}
            <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-xs font-semibold text-[#3A2016]">
              Stage {selectedIndex + 1} of {stages.length}
            </span>
          </div>
        </div>

        {/* 3D Perspective Stage Carousel */}
        <div
          role="region"
          aria-roledescription="carousel"
          aria-label="Institution verification stages"
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          className="i-carousel-stage mt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] focus-visible:rounded-2xl"
        >
          {stages.map((stage, index) => {
            const slot = getCarouselSlot(index, selectedIndex);
            const style = STATE_STYLES[stage.state];
            const isCenter = slot === 'center';
            const isSide = slot === 'prev' || slot === 'next';
            const isCurrentBackendStage = index === currentStageIndex;

            return (
              <article
                key={stage.id}
                data-slot={slot}
                aria-hidden={!isCenter && !isSide}
                aria-current={isCenter ? 'step' : undefined}
                onClick={() => {
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    return;
                  }
                  if (isSide) {
                    setSelectedIndex(index);
                  }
                }}
                className={`i-carousel-card flex flex-col justify-between rounded-[24px] p-4 sm:p-5 ${
                  isCenter
                    ? 'border-2 border-[#B85F38] bg-gradient-to-br from-[#FFFDFB] via-[#FCF4EE] to-[#F4DFCF] shadow-[0_22px_48px_rgba(58,32,22,0.20),0_4px_14px_rgba(184,95,56,0.16)]'
                    : 'border border-[#EBD4C6] bg-[#FCF4EE] shadow-[0_10px_24px_rgba(58,32,22,0.10)]'
                } ${isSide ? 'cursor-pointer' : ''}`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${style.nodeClass}`}
                    >
                      {stage.state === 'completed' ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : stage.state === 'action_required' ? (
                        <AlertCircle className="h-4 w-4" aria-hidden="true" />
                      ) : stage.state === 'current' ? (
                        <Clock className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        stage.id
                      )}
                    </span>

                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {isCurrentBackendStage && (
                        <span className="rounded-full bg-[#3A2016] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FCF4EE]">
                          Live Stage
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.badgeClass}`}
                      >
                        {stage.statusLabel}
                      </span>
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6A5C]">
                      Stage {stage.id} of {stages.length}
                    </p>
                    <h3
                      className={`mt-1 font-display leading-snug text-[#2B1A12] ${
                        isCenter ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
                      }`}
                    >
                      {stage.title}
                    </h3>
                  </div>

                  <p
                    className={`leading-relaxed text-[#8A6A5C] ${
                      isCenter ? 'text-xs sm:text-sm' : 'line-clamp-3 text-xs'
                    }`}
                  >
                    {stage.detail}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#EBD4C6]/80 pt-3 text-[11px]">
                  <span className="font-medium text-[#8A6A5C]">
                    {stage.dateLabel ? `Recorded: ${stage.dateLabel}` : 'Awaiting milestone date'}
                  </span>
                  {isSide && (
                    <span className="font-semibold text-[#B85F38]">
                      {slot === 'prev' ? 'Inspect ←' : '→ Inspect'}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Horizontal Five-Checkpoint Verification Timeline */}
        <div
          role="tablist"
          aria-label="Select verification stage checkpoint"
          className="mt-2 border-t border-[#EBD4C6] pt-4"
        >
          <ol className="grid w-full grid-cols-5 items-start">
            {stages.map((stage, idx) => {
              const isSelected = idx === selectedIndex;
              const isLiveStage =
                stage.state === 'current' || stage.state === 'action_required';
              const isCompleted = stage.state === 'completed';
              const isRejectedStage =
                application.verificationStatus === 'REJECTED' && stage.id === 5;
              const prevCompleted = idx > 0 && stages[idx - 1].state === 'completed';
              const nextConnected =
                idx < stages.length - 1 && isCompleted;

              let circleClasses =
                'h-8 w-8 border-2 border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C]';
              if (isCompleted) {
                circleClasses = isSelected
                  ? 'h-9 w-9 border-2 border-[#3A2016] bg-[#B85F38] text-[#FCF4EE] ring-4 ring-[#F2D9C9]'
                  : 'h-8 w-8 border-2 border-[#B85F38] bg-[#B85F38] text-[#FCF4EE]';
              } else if (isLiveStage) {
                circleClasses = isRejectedStage
                  ? 'h-10 w-10 border-2 border-[#A8382A] bg-[#A8382A] text-[#FCF4EE] ring-4 ring-[#A8382A]/20'
                  : 'h-10 w-10 border-2 border-[#B85F38] bg-[#3A2016] text-[#FCF4EE] ring-4 ring-[#E9B68F]/75 shadow-[0_4px_14px_rgba(184,95,56,0.28)]';
              } else if (isSelected) {
                circleClasses =
                  'h-9 w-9 border-2 border-[#B85F38] bg-[#FCF4EE] text-[#3A2016] ring-4 ring-[#F2D9C9]';
              }

              return (
                <li key={stage.id} className="min-w-0">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`Stage ${stage.id}: ${stage.title} (${stage.statusLabel})`}
                    onClick={() => setSelectedIndex(idx)}
                    className="group flex w-full cursor-pointer flex-col items-center focus-visible:outline-none"
                  >
                    <div className="relative flex h-10 w-full items-center justify-center">
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className={`absolute left-0 right-1/2 top-1/2 h-[3px] -translate-y-1/2 transition-colors ${
                            prevCompleted ? 'bg-[#B85F38]' : 'bg-[#EBD4C6]'
                          }`}
                        />
                      )}
                      {idx < stages.length - 1 && (
                        <span
                          aria-hidden="true"
                          className={`absolute left-1/2 right-0 top-1/2 h-[3px] -translate-y-1/2 transition-colors ${
                            nextConnected ? 'bg-[#B85F38]' : 'bg-[#EBD4C6]'
                          }`}
                        />
                      )}

                      <span
                        className={`relative z-10 flex items-center justify-center rounded-full text-xs font-bold transition-all group-hover:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-[#B85F38] ${circleClasses}`}
                      >
                        {isCompleted ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : isRejectedStage ? (
                          <AlertCircle className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          stage.id
                        )}
                      </span>
                    </div>

                    <span
                      className={`mt-1.5 block px-1 text-center text-[10px] leading-tight transition-colors sm:text-[11px] ${
                        isSelected
                          ? 'font-bold text-[#2B1A12]'
                          : isCompleted || isLiveStage
                            ? 'font-semibold text-[#3A2016]'
                            : 'font-medium text-[#8A6A5C]'
                      }`}
                    >
                      <span className="sm:hidden">{stage.shortTitle}</span>
                      <span className="hidden sm:inline">{stage.title}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </Card>

      {/* Dedicated Physical Verification Appointment Card (Always Visible Below Carousel) */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EBD4C6] pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F2D9C9] text-[#B85F38]">
              <CalendarClock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-xl text-[#2B1A12]">
                Physical Verification Appointment
              </h2>
              <p className="text-xs text-[#8A6A5C]">
                Confirmed visit schedule and field verification officer assignment.
              </p>
            </div>
          </div>

          <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-xs font-semibold text-[#3A2016]">
            Visit Status: {VISIT_STATUS_LABELS[tracking.visitStatus]}
          </span>
        </div>

        {isUnscheduled ? (
          <div className="mt-4 space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4">
            <p className="text-sm font-medium text-[#2B1A12]">
              Your physical verification visit has not yet been scheduled. You will see
              the confirmed appointment details here.
            </p>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#8A6A5C]">
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                Field Officer:{' '}
                <strong className="text-[#3A2016]">
                  {tracking.assignedOfficerName ?? 'Pending assignment'}
                </strong>
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <dl className="grid gap-4 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                  Appointment Date
                </dt>
                <dd className="mt-1 text-sm font-semibold text-[#2B1A12]">
                  {formattedAppointmentDate ?? 'Not recorded'}
                </dd>
              </div>
              <div>
                <dt className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                  Appointment Time
                </dt>
                <dd className="mt-1 text-sm font-semibold text-[#2B1A12]">
                  {tracking.appointmentTime ?? 'Not recorded'}
                </dd>
              </div>
              <div>
                <dt className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                  Field Officer
                </dt>
                <dd className="mt-1 text-sm font-semibold text-[#2B1A12]">
                  {tracking.assignedOfficerName ?? 'Pending assignment'}
                </dd>
              </div>
              <div>
                <dt className="font-semibold uppercase tracking-wide text-[#8A6A5C]">
                  Visit Status
                </dt>
                <dd className="mt-1 text-sm font-semibold text-[#B85F38]">
                  {VISIT_STATUS_LABELS[tracking.visitStatus]}
                </dd>
              </div>
            </dl>

            {tracking.authorizedVisitNotes && (
              <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 text-xs">
                <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-[#8A6A5C]">
                  <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Inspection Visit Notes
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#2B1A12]">
                  {tracking.authorizedVisitNotes}
                </p>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Administrative Decision Callout for APPROVED or REJECTED */}
      {application.verificationStatus === 'APPROVED' && (
        <Card className="border-[#B85F38]/35 bg-[#F2D9C9]/45">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <FileCheck2 className="mt-0.5 h-6 w-6 shrink-0 text-[#B85F38]" aria-hidden="true" />
              <div>
                <h2 className="font-display text-xl text-[#2B1A12]">
                  Institution Verified &amp; Approved
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#3A2016]">
                  Approved on{' '}
                  <strong>{formatDate(tracking.decidedAt) ?? 'record'}</strong>.
                  You can now access your verified institution dashboard.
                </p>
              </div>
            </div>
            <Link
              to={INSTITUTION_ROUTES.DASHBOARD}
              className="inline-flex items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
            >
              Open Institution Dashboard
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </Card>
      )}

      {application.verificationStatus === 'REJECTED' && (
        <Card className="border-[#A8382A]/35 bg-[#A8382A]/8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-[#A8382A]" aria-hidden="true" />
              <div className="space-y-1.5">
                <h2 className="font-display text-xl text-[#2B1A12]">
                  Application Decision: Rejected
                </h2>
                <p className="text-xs leading-relaxed text-[#3A2016]">
                  {application.rejectionReason ??
                    'Your application could not be approved in the current verification cycle.'}
                </p>
                <p className="text-xs text-[#8A6A5C]">
                  Next steps: Review the feedback, ensure your government registration and
                  supporting records are current, and coordinate with HRIDAYA support.
                </p>
              </div>
            </div>
            <Link
              to={INSTITUTION_ROUTES.REJECTED}
              className="inline-flex items-center gap-2 rounded-full border border-[#A8382A]/40 bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#A8382A] transition-colors hover:bg-[#A8382A]/10"
            >
              View Decision Details
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
