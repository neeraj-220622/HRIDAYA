import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const INSPECTION_ASSIGNMENT_STATUSES = [
  'ASSIGNED',
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'REINSPECTION_REQUESTED',
  'CANCELLED',
] as const;
export type InspectionAssignmentStatus =
  (typeof INSPECTION_ASSIGNMENT_STATUSES)[number];

export const INSPECTION_RATINGS = [
  'SATISFACTORY',
  'NEEDS_IMPROVEMENT',
  'UNSATISFACTORY',
] as const;
export type InspectionRating = (typeof INSPECTION_RATINGS)[number];

export const INSPECTION_RECOMMENDATIONS = [
  'RECOMMEND_APPROVAL',
  'RECOMMEND_REINSPECTION',
  'RECOMMEND_REJECTION',
] as const;
export type InspectionRecommendation =
  (typeof INSPECTION_RECOMMENDATIONS)[number];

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

export interface IInspectionAssignment {
  institutionId: Types.ObjectId;
  officerId: Types.ObjectId;
  assignedByAdminId?: Types.ObjectId;
  scheduledAt: Date;
  status: InspectionAssignmentStatus;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type InspectionAssignmentDocument =
  HydratedDocument<IInspectionAssignment>;

const inspectionAssignmentSchema = new Schema<IInspectionAssignment>(
  {
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: true,
    },
    officerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedByAdminId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    scheduledAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: INSPECTION_ASSIGNMENT_STATUSES,
      default: 'SCHEDULED',
    },
    notes: {
      type: String,
      trim: true,
    },
  },
  {
    collection: 'inspectionassignments',
    timestamps: true,
    strict: false,
  }
);

inspectionAssignmentSchema.index({ institutionId: 1 });
inspectionAssignmentSchema.index({ officerId: 1 });
inspectionAssignmentSchema.index({ status: 1 });

export const InspectionAssignment = model<IInspectionAssignment>(
  'InspectionAssignment',
  inspectionAssignmentSchema
);

export interface IInspectionFindingEntry {
  itemId?: string;
  sectionKey?: string;
  scope?: string;
  label: string;
  registeredValue?: string;
  observedValue?: string;
  result: string;
  remarks?: string;
  evidenceIds?: string[];
}

export interface IInspectionReport {
  reportCode?: string;
  visitId?: Types.ObjectId;
  assignmentId?: Types.ObjectId;
  institutionId: Types.ObjectId;
  officerId: Types.ObjectId;
  visitNumber?: number;
  checklistVersion?: string;
  institutionSnapshot?: {
    name?: string;
    institutionType?: string;
    registrationNumber?: string;
    description?: string;
    residentCapacity?: number;
    contactEmail?: string;
    contactPhone?: string;
    addressText?: string;
    representativeName?: string;
    representativeDesignation?: string;
    submittedDocuments?: Array<{
      documentId?: string;
      category?: string;
      originalFileName?: string;
    }>;
  };
  officerSnapshot?: {
    name?: string;
    email?: string;
    phone?: string;
  };
  commonFindings?: IInspectionFindingEntry[];
  categoryFindings?: IInspectionFindingEntry[];
  summaryCounts?: {
    verified: number;
    notVerified: number;
    needsClarification: number;
    notApplicable: number;
    total: number;
  };
  issuesIdentified?: string[];
  clarificationRequirements?: string[];
  overallSummary?: string;
  overallObservations?: string;
  evidenceReferences?: Array<{
    evidenceId: string;
    category?: string;
    description?: string;
    originalName?: string;
    uploadedAt?: Date;
  }>;
  overallOutcome?: string;
  adminReviewStatus?: string;
  startedAt?: Date;
  submittedAt?: Date;
  officerName?: string;
  visitDate?: Date;
  verifiedCapacity?: number;
  infrastructureStatus?: InspectionRating;
  hygieneStatus?: InspectionRating;
  residentCareStatus?: InspectionRating;
  documentsVerified?: boolean;
  findings?: string;
  officerNotes?: string;
  checklistItems?: Array<{
    label: string;
    status: InspectionRating;
    note?: string;
  }>;
  reportDocumentId?: string;
  reportDocumentName?: string;
  recommendation?: InspectionRecommendation;
  createdAt: Date;
  updatedAt: Date;
}

export type InspectionReportDocument = HydratedDocument<IInspectionReport>;

const inspectionReportSchema = new Schema<IInspectionReport>(
  {
    reportCode: { type: String, trim: true },
    visitId: { type: Schema.Types.ObjectId },
    assignmentId: { type: Schema.Types.ObjectId, ref: 'InspectionAssignment' },
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: true,
    },
    officerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    visitNumber: { type: Number },
    checklistVersion: { type: String, trim: true },
    overallSummary: { type: String, trim: true },
    overallOutcome: { type: String, trim: true },
    adminReviewStatus: { type: String, trim: true },
    startedAt: { type: Date },
    submittedAt: { type: Date, default: Date.now },
  },
  {
    collection: 'inspectionreports',
    timestamps: true,
    strict: false,
  }
);

inspectionReportSchema.index({ reportCode: 1 });
inspectionReportSchema.index({ visitId: 1 });
inspectionReportSchema.index({ assignmentId: 1 });
inspectionReportSchema.index({ institutionId: 1 });
inspectionReportSchema.index({ officerId: 1 });

export const InspectionReport = model<IInspectionReport>(
  'InspectionReport',
  inspectionReportSchema
);

export interface IInspectionEvidence {
  visitId?: Types.ObjectId;
  assignmentId?: Types.ObjectId;
  institutionId?: Types.ObjectId;
  officerId: Types.ObjectId;
  category?: string;
  description?: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  uploadedAt?: Date;
}

const inspectionEvidenceSchema = new Schema<IInspectionEvidence>(
  {
    visitId: { type: Schema.Types.ObjectId },
    assignmentId: { type: Schema.Types.ObjectId },
    institutionId: { type: Schema.Types.ObjectId },
    officerId: { type: Schema.Types.ObjectId, required: true },
    category: { type: String, trim: true },
    description: { type: String, trim: true },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 0 },
    storageKey: { type: String, required: true, trim: true },
    uploadedAt: { type: Date },
  },
  {
    collection: 'inspectionevidences',
    strict: false,
  }
);

inspectionEvidenceSchema.index({ visitId: 1 });
inspectionEvidenceSchema.index({ officerId: 1 });

export const InspectionEvidence = model<IInspectionEvidence>(
  'InspectionEvidence',
  inspectionEvidenceSchema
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
