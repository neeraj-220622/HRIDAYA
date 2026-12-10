import { Schema, Types, model } from 'mongoose';

export {
  ADMIN_REPORT_REVIEW_STATUSES,
  ASSIGNMENT_STATUSES,
  CHECKLIST_RESULTS,
  EVIDENCE_CATEGORIES,
  INSPECTION_ASSIGNMENT_STATUSES,
  INSPECTION_RATINGS,
  INSPECTION_RECOMMENDATIONS,
  InspectionAssignment,
  InspectionEvidence,
  InspectionReport,
  InspectionVisit,
  VISIT_PURPOSES,
} from '../../models/inspection.model';
export type {
  AdminReportReviewStatus,
  AssignmentStatus,
  ChecklistResult,
  EvidenceCategory,
  IAuditEntry,
  IChecklistResponseItem,
  IChecklistResponseItem as IInspectionFindingEntry,
  IInspectionAssignment,
  IInspectionEvidence,
  IInspectionReport,
  IInspectionVisit,
  InspectionAssignmentDocument,
  InspectionAssignmentStatus,
  InspectionEvidenceDocument,
  InspectionRating,
  InspectionRecommendation,
  InspectionReportDocument,
  InspectionVisitDocument,
  VisitPurpose,
} from '../../models/inspection.model';

export interface IFieldOfficerMeta {
  userId: Types.ObjectId;
  assignedRegion: string;
  createdAt: Date;
  updatedAt: Date;
}

const fieldOfficerMetaSchema = new Schema<IFieldOfficerMeta>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    assignedRegion: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    collection: 'fieldofficermetas',
    timestamps: true,
  }
);

export const FieldOfficerMeta = model<IFieldOfficerMeta>(
  'FieldOfficerMeta',
  fieldOfficerMetaSchema
);

export interface IAdminAuditLog {
  targetType:
    | 'INSTITUTION'
    | 'RESTAURANT'
    | 'INSPECTION'
    | 'USER'
    | 'FIELD_OFFICER';
  targetId: Types.ObjectId;
  action: string;
  previousStatus?: string;
  newStatus?: string;
  actorId: Types.ObjectId;
  actorName: string;
  actorRole: string;
  remarks?: string;
  createdAt: Date;
  updatedAt: Date;
}

const adminAuditLogSchema = new Schema<IAdminAuditLog>(
  {
    targetType: {
      type: String,
      enum: ['INSTITUTION', 'RESTAURANT', 'INSPECTION', 'USER', 'FIELD_OFFICER'],
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    action: { type: String, required: true, trim: true },
    previousStatus: { type: String, trim: true },
    newStatus: { type: String, trim: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, required: true, trim: true },
    actorRole: { type: String, required: true, trim: true },
    remarks: { type: String, trim: true },
  },
  {
    collection: 'adminauditlogs',
    timestamps: true,
  }
);

adminAuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
adminAuditLogSchema.index({ createdAt: -1 });

export const AdminAuditLog = model<IAdminAuditLog>(
  'AdminAuditLog',
  adminAuditLogSchema
);
