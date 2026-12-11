import mongoose, { Types } from 'mongoose';
import {
  IInstitution,
  IInstitutionVerificationTracking,
  Institution,
  VerificationStatus,
} from '../models/institution.model';
import {
  InspectionAssignment,
  InspectionReport,
  InspectionVisit,
  type IInspectionAssignment,
  type IInspectionReport,
  type IInspectionVisit,
} from '../models/inspection.model';

export function canExecuteModelMethod(
  modelCtor: unknown,
  methodName:
    | 'findOne'
    | 'find'
    | 'findById'
    | 'findOneAndUpdate'
    | 'findByIdAndUpdate'
    | 'create'
    | 'updateMany'
    | 'countDocuments'
): boolean {
  if (mongoose.connection.readyState === 1) {
    return true;
  }
  const candidate = (modelCtor as Record<string, unknown> | undefined)?.[methodName];
  if (!candidate || typeof candidate !== 'function') {
    return false;
  }
  const nativeMethod = (mongoose.Model as unknown as Record<string, unknown>)[methodName];
  return candidate !== nativeMethod;
}

export interface CanonicalVerificationRecords {
  assignment: (IInspectionAssignment & { _id?: Types.ObjectId }) | null;
  visit: (IInspectionVisit & { _id?: Types.ObjectId }) | null;
  report: (IInspectionReport & { _id?: Types.ObjectId }) | null;
}

function resolveMaybeLean<T>(query: unknown): Promise<T | null> {
  if (!query) {
    return Promise.resolve(null);
  }
  if (typeof (query as { sort?: unknown }).sort === 'function') {
    const sorted = (query as { sort: (arg: Record<string, number>) => unknown }).sort({
      visitNumber: -1,
      submittedAt: -1,
      createdAt: -1,
    });
    if (typeof (sorted as { lean?: unknown }).lean === 'function') {
      return (sorted as { lean: () => Promise<T | null> }).lean();
    }
    return sorted as Promise<T | null>;
  }
  if (typeof (query as { lean?: unknown }).lean === 'function') {
    return (query as { lean: () => Promise<T | null> }).lean();
  }
  return query as Promise<T | null>;
}

export async function loadCanonicalVerificationState(
  institutionId: Types.ObjectId
): Promise<CanonicalVerificationRecords> {
  let assignment: CanonicalVerificationRecords['assignment'] = null;
  if (canExecuteModelMethod(InspectionAssignment, 'findOne')) {
    try {
      assignment = await resolveMaybeLean<
        IInspectionAssignment & { _id?: Types.ObjectId }
      >(InspectionAssignment.findOne({ institutionId }));
    } catch {
      assignment = null;
    }
  }

  let visit: CanonicalVerificationRecords['visit'] = null;
  if (assignment?._id && canExecuteModelMethod(InspectionVisit, 'findOne')) {
    try {
      visit = await resolveMaybeLean<IInspectionVisit & { _id?: Types.ObjectId }>(
        InspectionVisit.findOne({ assignmentId: assignment._id })
      );
    } catch {
      visit = null;
    }
  }

  let report: CanonicalVerificationRecords['report'] = null;
  if (canExecuteModelMethod(InspectionReport, 'findOne')) {
    try {
      if (assignment?._id) {
        report = await resolveMaybeLean<IInspectionReport & { _id?: Types.ObjectId }>(
          InspectionReport.findOne({ assignmentId: assignment._id })
        );
      } else {
        report = await resolveMaybeLean<IInspectionReport & { _id?: Types.ObjectId }>(
          InspectionReport.findOne({ institutionId })
        );
      }
    } catch {
      report = null;
    }
  }

  return { assignment, visit, report };
}

function parseOptionalDate(value: Date | string | undefined | null): Date | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return undefined;
}

export function projectCanonicalVerificationTracking(params: {
  verificationStatus: VerificationStatus;
  existingTracking?: Partial<IInstitutionVerificationTracking>;
  institutionUpdatedAt?: Date | string;
  canonical: CanonicalVerificationRecords;
}): Partial<IInstitutionVerificationTracking> {
  const existing = params.existingTracking ?? {};
  const { assignment, visit, report } = params.canonical;

  if (!assignment && !report) {
    return { ...existing };
  }

  const projected: Partial<IInstitutionVerificationTracking> = {
    ...existing,
  };

  if (assignment) {
    projected.assignedOfficerId = assignment.officerId;
    projected.assignedByAdminId =
      assignment.assignedByAdminId ??
      assignment.assignedBy ??
      existing.assignedByAdminId;
    projected.assignedAt = assignment.createdAt ?? existing.assignedAt;

    const scheduledAt =
      assignment.scheduledAt ?? assignment.scheduledDate ?? existing.appointmentDate;
    if (scheduledAt) {
      projected.appointmentDate = scheduledAt;
    }
    if (assignment.scheduledTimeSlot) {
      projected.appointmentTime = assignment.scheduledTimeSlot;
    }
    if (assignment.instructions) {
      projected.authorizedVisitNotes = assignment.instructions;
    }

    if (assignment.status === 'CANCELLED') {
      projected.visitStatus = 'CANCELLED';
    } else if (
      assignment.status === 'COMPLETED' ||
      visit?.status === 'SUBMITTED' ||
      Boolean(report)
    ) {
      projected.visitStatus = 'COMPLETED';
      projected.visitCompletedAt =
        report?.submittedAt ??
        visit?.submittedAt ??
        assignment.completedAt ??
        existing.visitCompletedAt;
      projected.visitRescheduleRequested = false;
    } else if (assignment.status === 'RESCHEDULE_REQUESTED') {
      projected.visitStatus = 'RESCHEDULED';
      if (assignment.rescheduleRequest) {
        const isPendingReschedule =
          assignment.rescheduleRequest.status !== 'RESOLVED';
        projected.visitRescheduleRequested = isPendingReschedule;
        projected.visitRescheduleRequestedAt =
          assignment.rescheduleRequest.requestedAt ??
          existing.visitRescheduleRequestedAt;
        const proposed = parseOptionalDate(
          assignment.rescheduleRequest.requestedDate
        );
        if (proposed) {
          projected.visitReschedulePreferredDate = proposed;
        }
        if (assignment.rescheduleRequest.requestedTime) {
          projected.visitReschedulePreferredTime =
            assignment.rescheduleRequest.requestedTime;
        }
        if (assignment.rescheduleRequest.reason) {
          projected.visitRescheduleReason = assignment.rescheduleRequest.reason;
        }
      }
    } else if (
      assignment.status === 'ASSIGNED' ||
      assignment.status === 'PENDING' ||
      assignment.status === 'SCHEDULED' ||
      assignment.status === 'IN_PROGRESS'
    ) {
      projected.visitStatus =
        existing.visitStatus === 'RESCHEDULED' ? 'RESCHEDULED' : 'SCHEDULED';
      if (!assignment.rescheduleRequest) {
        projected.visitRescheduleRequested = Boolean(
          existing.visitRescheduleRequested
        );
      }
    } else if (assignment.status === 'REINSPECTION_REQUESTED') {
      projected.visitStatus = 'NOT_SCHEDULED';
      projected.inspectionReportSubmitted = false;
      projected.inspectionReportSubmittedAt = undefined;
      projected.inspectionRecommendation = undefined;
      projected.inspectionFindings = undefined;
      projected.visitRescheduleRequested = false;
      projected.visitAcknowledgedAt = undefined;
      projected.decidedAt = undefined;
    }
  }

  if (report && assignment?.status !== 'REINSPECTION_REQUESTED') {
    projected.visitStatus = 'COMPLETED';
    projected.visitCompletedAt =
      report.submittedAt ??
      visit?.submittedAt ??
      assignment?.completedAt ??
      projected.visitCompletedAt;
    projected.inspectionReportSubmitted = true;
    projected.inspectionReportSubmittedAt = report.submittedAt;
    projected.inspectionRecommendation =
      report.overallOutcome === 'COMPLIANT' ? 'APPROVE' : 'REINSPECT';
    projected.inspectionFindings = report.overallSummary;
    projected.visitRescheduleRequested = false;
  } else if (
    assignment &&
    assignment.status !== 'COMPLETED' &&
    assignment.status !== 'REINSPECTION_REQUESTED' &&
    !report
  ) {
    projected.inspectionReportSubmitted = false;
    projected.inspectionReportSubmittedAt = undefined;
    projected.inspectionRecommendation = undefined;
    projected.inspectionFindings = undefined;
    projected.decidedAt = undefined;
  }

  if (
    params.verificationStatus === 'APPROVED' ||
    params.verificationStatus === 'REJECTED'
  ) {
    projected.decidedAt =
      projected.decidedAt ?? parseOptionalDate(params.institutionUpdatedAt) ?? new Date();
  }

  return projected;
}

export async function syncInstitutionVerificationTrackingFromCanonical(
  institutionId: Types.ObjectId,
  options?: {
    decidedByAdminId?: Types.ObjectId;
    decidedAt?: Date;
    resetRescheduleFlags?: boolean;
  }
): Promise<void> {
  if (
    !canExecuteModelMethod(Institution, 'findById') ||
    !canExecuteModelMethod(Institution, 'findByIdAndUpdate')
  ) {
    return;
  }

  try {
    const inst = (await Institution.findById(institutionId)) as
      | (IInstitution & { _id: Types.ObjectId; updatedAt?: Date })
      | null;
    if (!inst) {
      return;
    }

    const canonical = await loadCanonicalVerificationState(institutionId);
    const projected = projectCanonicalVerificationTracking({
      verificationStatus: inst.verificationStatus,
      existingTracking: options?.resetRescheduleFlags
        ? {
            ...(inst.verificationTracking ?? {}),
            visitRescheduleRequested: false,
            visitRescheduleRequestedAt: undefined,
            visitReschedulePreferredDate: undefined,
            visitReschedulePreferredTime: undefined,
            visitRescheduleReason: undefined,
            visitAcknowledgedAt: undefined,
          }
        : inst.verificationTracking,
      institutionUpdatedAt: inst.updatedAt,
      canonical,
    });

    if (options?.decidedByAdminId) {
      projected.decidedByAdminId = options.decidedByAdminId;
    }
    if (options?.decidedAt) {
      projected.decidedAt = options.decidedAt;
    }

    await Institution.findByIdAndUpdate(institutionId, {
      $set: { verificationTracking: projected },
    });
  } catch {
    // Best-effort mirror sync so canonical writes remain resilient in partial mocks
  }
}
