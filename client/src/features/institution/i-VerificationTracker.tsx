import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import type { InstitutionApplication } from './i-institution.types';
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
    const visitDateLabel = formatDate(tracking.appointmentDate);
    const officerText = tracking.assignedOfficerName
      ? ` with ${tracking.assignedOfficerName}`
      : '';
    const acknowledgedText = tracking.visitAcknowledgedAt
      ? ' Confirmed by your institution.'
      : '';
    const rescheduleNotice = tracking.visitRescheduleRequested
      ? ` Reschedule requested (${formatDate(tracking.visitReschedulePreferredDate) ?? 'date pending'}${tracking.visitReschedulePreferredTime ? ` · ${tracking.visitReschedulePreferredTime}` : ''}).`
      : '';

    stage3 = {
      id: 3,
      title: 'Physical Verification Visit',
      shortTitle: 'Visit',
      state: tracking.visitAcknowledgedAt ? 'current' : 'action_required',
      statusLabel: tracking.visitRescheduleRequested
        ? 'Reschedule Requested'
        : tracking.visitAcknowledgedAt
          ? 'Visit Confirmed'
          : tracking.visitStatus === 'RESCHEDULED'
            ? 'Rescheduled'
            : 'Visit Scheduled',
      dateLabel: visitDateLabel,
      detail: tracking.appointmentTime
        ? `Visit scheduled at ${tracking.appointmentTime}${officerText}.${acknowledgedText}${rescheduleNotice} Keep original documents ready.`
        : `Physical verification visit scheduled${officerText}.${acknowledgedText}${rescheduleNotice}`,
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
    const recLabel = tracking.inspectionRecommendation
      ? ` Recommendation: ${tracking.inspectionRecommendation}.`
      : '';
    stage4 = {
      id: 4,
      title: 'Inspection Report Submitted',
      shortTitle: 'Report',
      state: 'completed',
      statusLabel: 'Completed',
      dateLabel: reportDate,
      detail: `Field inspection findings submitted for final administrative review.${recLabel}`,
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
        'Your application was not approved in this verification cycle.',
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
    const deltaY = Math.abs(event.clientY - start.y);

    if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > deltaY) {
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
        className="i-carousel-stage mt-2 focus-visible:rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
      >
        {stages.map((stage, index) => {
          const slot = getCarouselSlot(index, selectedIndex);
          const style = STATE_STYLES[stage.state];
          const isCenter = slot === 'center';
          const isSide = slot === 'prev' || slot === 'next';
          const isCurrentBackendStage = index === currentStageIndex;
          const isDecisionStageWithAction =
            isCenter &&
            stage.id === 5 &&
            (application.verificationStatus === 'APPROVED' ||
              application.verificationStatus === 'REJECTED');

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
              <div className="min-w-0 space-y-2.5">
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

                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6A5C]">
                    Stage {stage.id} of {stages.length}
                  </p>
                  <h3
                    className={`mt-1 line-clamp-2 font-display leading-snug text-[#2B1A12] ${
                      isCenter ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
                    }`}
                  >
                    {stage.title}
                  </h3>
                </div>

                <p
                  className={`leading-relaxed text-[#8A6A5C] ${
                    isCenter ? 'line-clamp-3 text-xs sm:text-sm' : 'line-clamp-3 text-xs'
                  }`}
                >
                  {stage.detail}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[#EBD4C6]/80 pt-3 text-[11px]">
                <span className="truncate font-medium text-[#8A6A5C]">
                  {stage.dateLabel ? `Recorded: ${stage.dateLabel}` : 'Awaiting milestone date'}
                </span>

                {isSide && (
                  <span className="shrink-0 font-semibold text-[#B85F38]">
                    {slot === 'prev' ? 'Inspect ←' : '→ Inspect'}
                  </span>
                )}

                {isDecisionStageWithAction && (
                  <Link
                    to={
                      application.verificationStatus === 'APPROVED'
                        ? INSTITUTION_ROUTES.DASHBOARD
                        : INSTITUTION_ROUTES.REJECTED
                    }
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#B85F38] hover:text-[#3A2016]"
                  >
                    <span>
                      {application.verificationStatus === 'APPROVED'
                        ? 'Open Dashboard'
                        : 'Decision Details'}
                    </span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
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
            const nextConnected = idx < stages.length - 1 && isCompleted;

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
  );
}
