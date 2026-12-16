import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const IMPACT_EVIDENCE_CATEGORIES = [
  'DISTRIBUTION_ACTIVITY',
  'GOODS_OR_STOCK',
  'REDACTED_RECORD',
  'PARTNER_REGISTRATION',
  'PARTNER_IDENTITY',
  'INSPECTION_FINDING',
] as const;
export type ImpactEvidenceCategory = (typeof IMPACT_EVIDENCE_CATEGORIES)[number];

export interface IImpactEvidence {
  uploaderUserId: Types.ObjectId;
  institutionId?: Types.ObjectId | null;
  donationId?: Types.ObjectId | null;
  reportId?: Types.ObjectId | null;
  partnerId?: Types.ObjectId | null;
  category: ImpactEvidenceCategory;
  originalFileName: string;
  storageKey: string;
  storageDriver: 'LOCAL_PRIVATE' | 'GRIDFS';
  gridFsFileId?: string;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
  sizeBytes: number;
  sha256: string;
  donorVisible: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function stripEvidenceStorage(_doc: unknown, result: Record<string, unknown>) {
  delete result.storageKey;
  delete result.gridFsFileId;
  return result;
}

const impactEvidenceSchema = new Schema<IImpactEvidence>(
  {
    uploaderUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', default: null, index: true },
    donationId: { type: Schema.Types.ObjectId, ref: 'Donation', default: null, index: true },
    reportId: { type: Schema.Types.ObjectId, ref: 'UtilisationReport', default: null, index: true },
    partnerId: { type: Schema.Types.ObjectId, ref: 'VerificationPartner', default: null, index: true },
    category: { type: String, enum: IMPACT_EVIDENCE_CATEGORIES, required: true },
    originalFileName: { type: String, required: true, trim: true, maxlength: 120 },
    storageKey: { type: String, required: true, select: false },
    storageDriver: { type: String, enum: ['LOCAL_PRIVATE', 'GRIDFS'], required: true },
    gridFsFileId: { type: String, select: false },
    mimeType: { type: String, enum: ['application/pdf', 'image/jpeg', 'image/png'], required: true },
    sizeBytes: { type: Number, min: 1, required: true },
    sha256: { type: String, required: true },
    donorVisible: { type: Boolean, default: false, required: true },
  },
  {
    collection: 'impacttrack_evidence',
    timestamps: true,
    toJSON: { transform: stripEvidenceStorage },
    toObject: { transform: stripEvidenceStorage },
  }
);
impactEvidenceSchema.index({ reportId: 1, createdAt: 1 });

export const ImpactEvidenceModel = model<IImpactEvidence>('ImpactEvidence', impactEvidenceSchema);

export const VERIFICATION_PARTNER_STATUSES = [
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
] as const;
export type VerificationPartnerStatus = (typeof VERIFICATION_PARTNER_STATUSES)[number];

export interface IVerificationPartner {
  organisationName: string;
  address: string;
  registrationDetails?: string | null;
  representativeUserId: Types.ObjectId;
  representativeName: string;
  representativeContact: string;
  serviceAreas: string[];
  conflictDeclaration: string;
  evidenceIds: Types.ObjectId[];
  status: VerificationPartnerStatus;
  reviewRemarks?: string | null;
  reviewedByUserId?: Types.ObjectId | null;
  reviewedAt?: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const partnerSchema = new Schema<IVerificationPartner>(
  {
    organisationName: { type: String, required: true, trim: true, maxlength: 160 },
    address: { type: String, required: true, trim: true, maxlength: 400 },
    registrationDetails: { type: String, trim: true, maxlength: 300, default: null },
    representativeUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    representativeName: { type: String, required: true, trim: true, maxlength: 120 },
    representativeContact: { type: String, required: true, trim: true, maxlength: 120 },
    serviceAreas: { type: [String], required: true, validate: (items: string[]) => items.length > 0 },
    conflictDeclaration: { type: String, required: true, trim: true, maxlength: 1200 },
    evidenceIds: [{ type: Schema.Types.ObjectId, ref: 'ImpactEvidence' }],
    status: { type: String, enum: VERIFICATION_PARTNER_STATUSES, default: 'PENDING_REVIEW', index: true },
    reviewRemarks: { type: String, trim: true, maxlength: 1000, default: null },
    reviewedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true, required: true },
  },
  { collection: 'verification_partners', timestamps: true }
);
partnerSchema.index({ status: 1, isActive: 1, createdAt: -1 });
export const VerificationPartnerModel = model<IVerificationPartner>('VerificationPartner', partnerSchema);

export const VERIFICATION_ASSIGNMENT_STATUSES = [
  'OFFERED',
  'ACCEPTED',
  'DECLINED',
  'REASSIGNED',
  'FINDINGS_SUBMITTED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type VerificationAssignmentStatus = (typeof VERIFICATION_ASSIGNMENT_STATUSES)[number];

export interface IVerificationAssignment {
  reportId: Types.ObjectId;
  institutionId: Types.ObjectId;
  primaryPartnerId: Types.ObjectId;
  backupPartnerId?: Types.ObjectId | null;
  activePartnerId: Types.ObjectId;
  createdByAdminId: Types.ObjectId;
  status: VerificationAssignmentStatus;
  scheduledDate?: Date | null;
  instructions: string;
  assignmentCodeHash?: string;
  declinedReason?: string | null;
  inspectionMethod?: 'REMOTE' | 'PHYSICAL' | null;
  findings?: string | null;
  inspectedDetails?: string | null;
  discrepancy?: string | null;
  recommendation?: 'SUPPORTS_CLAIM' | 'PARTIAL_SUPPORT' | 'DOES_NOT_SUPPORT' | null;
  evidenceIds: Types.ObjectId[];
  submittedAt?: Date | null;
  reviewedByAdminId?: Types.ObjectId | null;
  reviewedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const assignmentSchema = new Schema<IVerificationAssignment>(
  {
    reportId: { type: Schema.Types.ObjectId, ref: 'UtilisationReport', required: true, index: true },
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    primaryPartnerId: { type: Schema.Types.ObjectId, ref: 'VerificationPartner', required: true },
    backupPartnerId: { type: Schema.Types.ObjectId, ref: 'VerificationPartner', default: null },
    activePartnerId: { type: Schema.Types.ObjectId, ref: 'VerificationPartner', required: true, index: true },
    createdByAdminId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: VERIFICATION_ASSIGNMENT_STATUSES, default: 'OFFERED', index: true },
    scheduledDate: { type: Date, default: null },
    instructions: { type: String, required: true, trim: true, maxlength: 1200 },
    assignmentCodeHash: { type: String, select: false },
    declinedReason: { type: String, trim: true, maxlength: 600, default: null },
    inspectionMethod: { type: String, enum: ['REMOTE', 'PHYSICAL', null], default: null },
    findings: { type: String, trim: true, maxlength: 3000, default: null },
    inspectedDetails: { type: String, trim: true, maxlength: 1500, default: null },
    discrepancy: { type: String, trim: true, maxlength: 1500, default: null },
    recommendation: { type: String, enum: ['SUPPORTS_CLAIM', 'PARTIAL_SUPPORT', 'DOES_NOT_SUPPORT', null], default: null },
    evidenceIds: [{ type: Schema.Types.ObjectId, ref: 'ImpactEvidence' }],
    submittedAt: { type: Date, default: null },
    reviewedByAdminId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { collection: 'verification_assignments', timestamps: true }
);
assignmentSchema.index({ reportId: 1, createdAt: -1 });
export const VerificationAssignmentModel = model<IVerificationAssignment>('VerificationAssignment', assignmentSchema);

export interface IImpactAudit {
  entityType: 'REPORT' | 'PARTNER' | 'ASSIGNMENT' | 'CONCERN';
  entityId: Types.ObjectId;
  reportId?: Types.ObjectId | null;
  actorUserId: Types.ObjectId;
  actorRole: string;
  action: string;
  fromValue?: string | null;
  toValue?: string | null;
  remarks?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}
const auditSchema = new Schema<IImpactAudit>(
  {
    entityType: { type: String, enum: ['REPORT', 'PARTNER', 'ASSIGNMENT', 'CONCERN'], required: true },
    entityId: { type: Schema.Types.ObjectId, required: true, index: true },
    reportId: { type: Schema.Types.ObjectId, ref: 'UtilisationReport', default: null, index: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, maxlength: 100 },
    fromValue: { type: String, default: null },
    toValue: { type: String, default: null },
    remarks: { type: String, trim: true, maxlength: 1500, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { collection: 'impacttrack_audit', versionKey: false }
);
auditSchema.index({ entityType: 1, entityId: 1, createdAt: 1 });
export const ImpactAuditModel = model<IImpactAudit>('ImpactAudit', auditSchema);

export interface IUtilisationCorrection {
  sourceReportId: Types.ObjectId;
  institutionId: Types.ObjectId;
  adminUserId: Types.ObjectId;
  explanation: string;
  quantities: Record<string, number>;
  createdAt: Date;
}
const utilisationCorrectionSchema = new Schema<IUtilisationCorrection>(
  {
    sourceReportId: { type: Schema.Types.ObjectId, ref: 'UtilisationReport', required: true, index: true },
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    adminUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    explanation: { type: String, required: true, trim: true, minlength: 10, maxlength: 1500 },
    quantities: { type: Schema.Types.Mixed, required: true },
  },
  { collection: 'utilisation_corrections', timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);
utilisationCorrectionSchema.index({ sourceReportId: 1, createdAt: 1 });
export const UtilisationCorrectionModel = model<IUtilisationCorrection>('UtilisationCorrection', utilisationCorrectionSchema);

export interface IDonationImpactUpdate {
  donationId: Types.ObjectId;
  institutionId: Types.ObjectId;
  donorId: Types.ObjectId;
  submittedBy: Types.ObjectId;
  evidenceId: Types.ObjectId;
  thankYouMessage: string;
  idempotencyKey: string;
  requestFingerprint: string;
  status: 'SENT';
  createdAt: Date;
}
const donationImpactUpdateSchema = new Schema<IDonationImpactUpdate>(
  {
    donationId: { type: Schema.Types.ObjectId, ref: 'Donation', required: true, index: true },
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    donorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    submittedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    evidenceId: { type: Schema.Types.ObjectId, ref: 'ImpactEvidence', required: true, unique: true },
    thankYouMessage: { type: String, required: true, trim: true, maxlength: 1000 },
    idempotencyKey: { type: String, required: true, trim: true, maxlength: 128 },
    requestFingerprint: { type: String, required: true, select: false },
    status: { type: String, enum: ['SENT'], required: true, default: 'SENT' },
  },
  { collection: 'donation_impact_updates', timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);
donationImpactUpdateSchema.index({ donationId: 1, createdAt: 1 });
donationImpactUpdateSchema.index({ donationId: 1, idempotencyKey: 1 }, { unique: true });
donationImpactUpdateSchema.index({ donorId: 1, createdAt: -1 });
export const DonationImpactUpdateModel = model<IDonationImpactUpdate>('DonationImpactUpdate', donationImpactUpdateSchema);

export const DONOR_CONCERN_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] as const;
export interface IDonorConcern {
  donationId: Types.ObjectId;
  reportId?: Types.ObjectId | null;
  institutionId: Types.ObjectId;
  donorUserId: Types.ObjectId;
  description: string;
  status: (typeof DONOR_CONCERN_STATUSES)[number];
  resolution?: string | null;
  reviewedByAdminId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}
const concernSchema = new Schema<IDonorConcern>(
  {
    donationId: { type: Schema.Types.ObjectId, ref: 'Donation', required: true, index: true },
    reportId: { type: Schema.Types.ObjectId, ref: 'UtilisationReport', default: null, index: true },
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    donorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    description: { type: String, required: true, trim: true, maxlength: 1500 },
    status: { type: String, enum: DONOR_CONCERN_STATUSES, default: 'OPEN', index: true },
    resolution: { type: String, trim: true, maxlength: 1000, default: null },
    reviewedByAdminId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { collection: 'donor_utilisation_concerns', timestamps: true }
);
concernSchema.index({ status: 1, createdAt: -1 });
export const DonorConcernModel = model<IDonorConcern>('DonorConcern', concernSchema);
