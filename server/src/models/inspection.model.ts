import { HydratedDocument, Schema, Types, model } from 'mongoose';
import { InstitutionType } from './institution.model';
import { UserRole } from './user.model';

export const ASSIGNMENT_STATUSES = [
  'PENDING',
  'ASSIGNED',
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'RESCHEDULE_REQUESTED',
  'REINSPECTION_REQUESTED',
  'CANCELLED',
] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];
export const INSPECTION_ASSIGNMENT_STATUSES = ASSIGNMENT_STATUSES;
export type InspectionAssignmentStatus = AssignmentStatus;

export const VISIT_PURPOSES = [
  'INITIAL_VERIFICATION',
  'REINSPECTION',
  'CLARIFICATION',
] as const;
export type VisitPurpose = (typeof VISIT_PURPOSES)[number];

export const CHECKLIST_RESULTS = [
  'VERIFIED',
  'NOT_VERIFIED',
  'NEEDS_CLARIFICATION',
  'NOT_APPLICABLE',
] as const;
export type ChecklistResult = (typeof CHECKLIST_RESULTS)[number];

export const EVIDENCE_CATEGORIES = [
  'EXTERIOR',
  'NAME_BOARD',
  'FACILITIES',
  'ACCOMMODATION',
  'DINING_KITCHEN',
  'SANITATION',
  'SAFETY',
  'OTHER',
] as const;
export type EvidenceCategory = (typeof EVIDENCE_CATEGORIES)[number];

export interface IAuditEntry {
  action: string;
  actorId: Types.ObjectId;
  actorRole: UserRole;
  previousStatus?: string;
  newStatus?: string;
  note?: string;
  timestamp: Date;
}

export interface IInspectionAssignment {
  institutionId: Types.ObjectId;
  officerId: Types.ObjectId;
  assignedBy?: Types.ObjectId;
  assignedByAdminId?: Types.ObjectId;
  visitNumber: number;
  visitPurpose: VisitPurpose;
  scheduledDate?: Date;
  scheduledAt?: Date;
  scheduledTimeSlot?: string;
  instructions?: string;
  notes?: string;
  status: AssignmentStatus;
  rescheduleRequest?: {
    requestedDate?: string;
    requestedTime?: string;
    requestedByRole?: 'INSTITUTION_REPRESENTATIVE' | 'VERIFICATION_OFFICER';
    reason: string;
    requestedAt: Date;
    status?: 'PENDING' | 'RESOLVED';
    resolvedAt?: Date;
    resolvedNote?: string;
  };
  startedAt?: Date;
  completedAt?: Date;
  auditTrail: IAuditEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IChecklistResponseItem {
  itemId: string;
  sectionKey: string;
  scope: 'COMMON' | 'INSTITUTION_SPECIFIC';
  label: string;
  registeredValue?: string;
  observedValue?: string;
  result: ChecklistResult;
  remarks?: string;
  evidenceIds: string[];
}

export interface IInspectionVisit {
  assignmentId: Types.ObjectId;
  institutionId: Types.ObjectId;
  officerId: Types.ObjectId;
  visitNumber: number;
  institutionType: InstitutionType;
  checklistVersion: string;
  checklistResponses: IChecklistResponseItem[];
  overallObservations: string;
  issuesIdentified: string[];
  clarificationRequirements: string[];
  status: 'IN_PROGRESS' | 'SUBMITTED';
  startedAt: Date;
  submittedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IInspectionEvidence {
  visitId: Types.ObjectId;
  assignmentId: Types.ObjectId;
  institutionId: Types.ObjectId;
  officerId: Types.ObjectId;
  category: EvidenceCategory;
  description: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  uploadedAt: Date;
}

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

export const ADMIN_REPORT_REVIEW_STATUSES = [
  'PENDING_ADMIN_REVIEW',
  'REVIEWED',
  'APPROVED',
  'REJECTED',
  'CORRECTIONS_REQUIRED',
  'REINSPECTION_REQUESTED',
] as const;
export type AdminReportReviewStatus =
  (typeof ADMIN_REPORT_REVIEW_STATUSES)[number];

export interface IInspectionReport {
  reportCode: string;
  visitId: Types.ObjectId;
  assignmentId: Types.ObjectId;
  institutionId: Types.ObjectId;
  officerId: Types.ObjectId;
  visitNumber: number;
  institutionSnapshot: {
    name: string;
    institutionType: InstitutionType;
    registrationNumber?: string;
    description: string;
    residentCapacity?: number;
    contactEmail: string;
    contactPhone: string;
    addressText: string;
    representativeName?: string;
    representativeDesignation?: string;
    submittedDocuments: Array<{
      documentId: string;
      category: string;
      originalFileName: string;
    }>;
  };
  officerSnapshot: {
    name: string;
    email: string;
    phone: string;
  };
  checklistVersion: string;
  commonFindings: IChecklistResponseItem[];
  categoryFindings: IChecklistResponseItem[];
  summaryCounts: {
    verified: number;
    notVerified: number;
    needsClarification: number;
    notApplicable: number;
    total: number;
  };
  issuesIdentified: string[];
  clarificationRequirements: string[];
  overallSummary: string;
  overallObservations?: string;
  evidenceReferences: Array<{
    evidenceId: string;
    category: EvidenceCategory;
    description: string;
    originalName: string;
    uploadedAt: Date;
  }>;
  overallOutcome: 'COMPLIANT' | 'ISSUES_FOUND';
  adminReviewStatus: AdminReportReviewStatus;
  startedAt: Date;
  submittedAt: Date;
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

const auditEntrySchema = new Schema<IAuditEntry>(
  {
    action: { type: String, required: true, trim: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorRole: { type: String, required: true },
    previousStatus: { type: String },
    newStatus: { type: String },
    note: { type: String, trim: true },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const checklistResponseSchema = new Schema<IChecklistResponseItem>(
  {
    itemId: { type: String, required: true, trim: true },
    sectionKey: { type: String, required: true, trim: true },
    scope: {
      type: String,
      enum: ['COMMON', 'INSTITUTION_SPECIFIC'],
      required: true,
    },
    label: { type: String, required: true, trim: true },
    registeredValue: { type: String, trim: true },
    observedValue: { type: String, trim: true },
    result: {
      type: String,
      enum: CHECKLIST_RESULTS,
      required: true,
    },
    remarks: { type: String, trim: true },
    evidenceIds: { type: [String], default: [] },
  },
  { _id: false }
);

const inspectionAssignmentSchema = new Schema<IInspectionAssignment>(
  {
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: true,
      index: true,
    },
    officerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    assignedByAdminId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    visitNumber: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    visitPurpose: {
      type: String,
      enum: VISIT_PURPOSES,
      default: 'INITIAL_VERIFICATION',
    },
    scheduledDate: {
      type: Date,
      required: false,
    },
    scheduledAt: {
      type: Date,
      required: false,
    },
    scheduledTimeSlot: {
      type: String,
      required: false,
      trim: true,
    },
    instructions: {
      type: String,
      trim: true,
    },
    notes: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ASSIGNMENT_STATUSES,
      default: 'SCHEDULED',
      index: true,
    },
    rescheduleRequest: {
      requestedDate: { type: String, trim: true },
      requestedTime: { type: String, trim: true },
      requestedByRole: {
        type: String,
        enum: ['INSTITUTION_REPRESENTATIVE', 'VERIFICATION_OFFICER'],
      },
      reason: { type: String, trim: true },
      requestedAt: { type: Date },
      status: {
        type: String,
        enum: ['PENDING', 'RESOLVED'],
      },
      resolvedAt: { type: Date },
      resolvedNote: { type: String, trim: true },
    },
    startedAt: { type: Date },
    completedAt: { type: Date },
    auditTrail: {
      type: [auditEntrySchema],
      default: [],
    },
  },
  {
    collection: 'inspectionassignments',
    timestamps: true,
    strict: false,
  }
);

const inspectionVisitSchema = new Schema<IInspectionVisit>(
  {
    assignmentId: {
      type: Schema.Types.ObjectId,
      ref: 'InspectionAssignment',
      required: true,
      unique: true,
    },
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: true,
      index: true,
    },
    officerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    visitNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    institutionType: {
      type: String,
      enum: ['ORPHANAGE', 'OLD_AGE_HOME'],
      required: true,
    },
    checklistVersion: {
      type: String,
      required: true,
      default: '1.0.0',
    },
    checklistResponses: {
      type: [checklistResponseSchema],
      default: [],
    },
    overallObservations: {
      type: String,
      trim: true,
      default: '',
    },
    issuesIdentified: {
      type: [String],
      default: [],
    },
    clarificationRequirements: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['IN_PROGRESS', 'SUBMITTED'],
      default: 'IN_PROGRESS',
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    submittedAt: { type: Date },
  },
  { timestamps: true }
);

const inspectionEvidenceSchema = new Schema<IInspectionEvidence>(
  {
    visitId: {
      type: Schema.Types.ObjectId,
      ref: 'InspectionVisit',
      required: true,
      index: true,
    },
    assignmentId: {
      type: Schema.Types.ObjectId,
      ref: 'InspectionAssignment',
      required: true,
    },
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: true,
    },
    officerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: EVIDENCE_CATEGORIES,
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    storageKey: { type: String, required: true, trim: true, select: false },
    uploadedAt: { type: Date, default: Date.now },
  },
  {
    collection: 'inspectionevidences',
    strict: false,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.storageKey;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.storageKey;
        return ret;
      },
    },
  }
);

const inspectionReportSchema = new Schema<IInspectionReport>(
  {
    reportCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    visitId: {
      type: Schema.Types.ObjectId,
      ref: 'InspectionVisit',
      required: true,
      unique: true,
    },
    assignmentId: {
      type: Schema.Types.ObjectId,
      ref: 'InspectionAssignment',
      required: true,
      index: true,
    },
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: true,
      index: true,
    },
    officerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    visitNumber: { type: Number, required: true, min: 1 },
    institutionSnapshot: {
      name: { type: String, required: true },
      institutionType: { type: String, enum: ['ORPHANAGE', 'OLD_AGE_HOME'], required: true },
      registrationNumber: { type: String },
      description: { type: String, required: true },
      residentCapacity: { type: Number },
      contactEmail: { type: String, required: true },
      contactPhone: { type: String, required: true },
      addressText: { type: String, required: true },
      representativeName: { type: String },
      representativeDesignation: { type: String },
      submittedDocuments: [
        {
          documentId: { type: String, required: true },
          category: { type: String, required: true },
          originalFileName: { type: String, required: true },
          _id: false,
        },
      ],
    },
    officerSnapshot: {
      name: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String, required: true },
    },
    checklistVersion: { type: String, required: true },
    commonFindings: { type: [checklistResponseSchema], default: [] },
    categoryFindings: { type: [checklistResponseSchema], default: [] },
    summaryCounts: {
      verified: { type: Number, required: true },
      notVerified: { type: Number, required: true },
      needsClarification: { type: Number, required: true },
      notApplicable: { type: Number, required: true },
      total: { type: Number, required: true },
    },
    issuesIdentified: { type: [String], default: [] },
    clarificationRequirements: { type: [String], default: [] },
    overallSummary: { type: String, required: true },
    evidenceReferences: [
      {
        evidenceId: { type: String, required: true },
        category: { type: String, enum: EVIDENCE_CATEGORIES, required: true },
        description: { type: String, required: true },
        originalName: { type: String, required: true },
        uploadedAt: { type: Date, required: true },
        _id: false,
      },
    ],
    overallOutcome: {
      type: String,
      enum: ['COMPLIANT', 'ISSUES_FOUND'],
      required: true,
    },
    adminReviewStatus: {
      type: String,
      enum: ADMIN_REPORT_REVIEW_STATUSES,
      default: 'PENDING_ADMIN_REVIEW',
    },
    startedAt: { type: Date, required: true },
    submittedAt: { type: Date, required: true },
  },
  {
    collection: 'inspectionreports',
    timestamps: true,
    strict: false,
  }
);

export type InspectionAssignmentDocument = HydratedDocument<IInspectionAssignment>;
export type InspectionVisitDocument = HydratedDocument<IInspectionVisit>;
export type InspectionEvidenceDocument = HydratedDocument<IInspectionEvidence>;
export type InspectionReportDocument = HydratedDocument<IInspectionReport>;

export const InspectionAssignment = model<IInspectionAssignment>(
  'InspectionAssignment',
  inspectionAssignmentSchema
);
export const InspectionVisit = model<IInspectionVisit>(
  'InspectionVisit',
  inspectionVisitSchema
);
export const InspectionEvidence = model<IInspectionEvidence>(
  'InspectionEvidence',
  inspectionEvidenceSchema
);
export const InspectionReport = model<IInspectionReport>(
  'InspectionReport',
  inspectionReportSchema
);
