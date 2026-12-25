import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const UTILISATION_DISPOSITIONS = [
  'UTILIZED',
  'DAMAGED',
  'TRANSFERRED',
  'UNACCOUNTED',
  'IN_STOCK',
] as const;
export type UtilisationDisposition = (typeof UTILISATION_DISPOSITIONS)[number];

export const UTILISATION_REPORT_STATUSES = [
  'PROCESSING', // Internal idempotency/compensation state; never returned as submitted.
  'APPROVING', // Internal multi-contribution accounting transition.
  'RELEASING', // Internal multi-contribution rejection transition.
  'SUBMITTED',
  'NEEDS_INFORMATION',
  'APPROVED',
  'REJECTED',
  'ESCALATED',
  'FAILED', // Internal failed submission retained for retry/audit diagnosis.
] as const;
export type UtilisationReportStatus = (typeof UTILISATION_REPORT_STATUSES)[number];

export const UTILISATION_VERIFICATION_LEVELS = [
  'INSTITUTION_REPORTED',
  'EVIDENCE_REVIEWED',
  'INDEPENDENTLY_CORROBORATED',
  'PHYSICALLY_VERIFIED',
] as const;
export type UtilisationVerificationLevel =
  (typeof UTILISATION_VERIFICATION_LEVELS)[number];

export interface IUtilisationQuantities {
  utilized: number;
  damaged: number;
  transferred: number;
  unaccounted: number;
  inStock: number;
}

export interface IUtilisationAllocation extends IUtilisationQuantities {
  contributionId: Types.ObjectId;
  reservedQuantity: number;
  reservationId: string;
}

export interface IUtilisationReport {
  institutionId: Types.ObjectId;
  reportingUserId: Types.ObjectId;
  reportDate: Date;
  location: string;
  description: string;
  selector: {
    needId?: Types.ObjectId | null;
    needItemId?: Types.ObjectId | null;
    itemName?: string | null;
    category?: string | null;
    unit: string;
  };
  status: UtilisationReportStatus;
  verificationLevel: UtilisationVerificationLevel;
  quantities: IUtilisationQuantities;
  explanations: {
    damaged?: string | null;
    transferDestination?: string | null;
    transfer?: string | null;
    unaccounted?: string | null;
  };
  reviewFlags: string[];
  evidenceIds: Types.ObjectId[];
  clarificationRequest?: string | null;
  clarificationResponse?: string | null;
  correctionOfReportId?: Types.ObjectId | null;
  allocations: IUtilisationAllocation[];
  idempotencyKey: string;
  requestFingerprint: string;
  processingStartedAt?: Date | null;
  failureCode?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UtilisationReportDocument = HydratedDocument<IUtilisationReport>;

const quantitiesSchema = new Schema<IUtilisationQuantities>(
  {
    utilized: { type: Number, min: 0, required: true },
    damaged: { type: Number, min: 0, required: true },
    transferred: { type: Number, min: 0, required: true },
    unaccounted: { type: Number, min: 0, required: true },
    inStock: { type: Number, min: 0, required: true },
  },
  { _id: false }
);

const allocationSchema = new Schema<IUtilisationAllocation>(
  {
    contributionId: {
      type: Schema.Types.ObjectId,
      ref: 'Donation',
      required: true,
    },
    utilized: { type: Number, min: 0, required: true },
    damaged: { type: Number, min: 0, required: true },
    transferred: { type: Number, min: 0, required: true },
    unaccounted: { type: Number, min: 0, required: true },
    inStock: { type: Number, min: 0, required: true },
    reservedQuantity: { type: Number, min: 0, required: true },
    reservationId: { type: String, required: true },
  },
  { _id: false }
);

const reportSchema = new Schema<IUtilisationReport>(
  {
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: true,
      index: true,
    },
    reportingUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reportDate: { type: Date, required: true },
    location: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    selector: {
      needId: { type: Schema.Types.ObjectId, ref: 'Need', default: null },
      needItemId: { type: Schema.Types.ObjectId, default: null },
      itemName: { type: String, trim: true, default: null },
      category: { type: String, trim: true, default: null },
      unit: { type: String, required: true, trim: true },
    },
    status: {
      type: String,
      enum: UTILISATION_REPORT_STATUSES,
      required: true,
      default: 'PROCESSING',
      index: true,
    },
    verificationLevel: {
      type: String,
      enum: UTILISATION_VERIFICATION_LEVELS,
      required: true,
      default: 'INSTITUTION_REPORTED',
    },
    quantities: { type: quantitiesSchema, required: true },
    explanations: {
      damaged: { type: String, trim: true, maxlength: 1000, default: null },
      transferDestination: { type: String, trim: true, maxlength: 300, default: null },
      transfer: { type: String, trim: true, maxlength: 1000, default: null },
      unaccounted: { type: String, trim: true, maxlength: 1000, default: null },
    },
    reviewFlags: { type: [String], default: [] },
    evidenceIds: [{ type: Schema.Types.ObjectId, ref: 'ImpactEvidence' }],
    clarificationRequest: { type: String, trim: true, maxlength: 1200, default: null },
    clarificationResponse: { type: String, trim: true, maxlength: 1200, default: null },
    correctionOfReportId: { type: Schema.Types.ObjectId, ref: 'UtilisationReport', default: null },
    allocations: { type: [allocationSchema], required: true, default: [] },
    idempotencyKey: { type: String, required: true, trim: true },
    requestFingerprint: { type: String, required: true },
    processingStartedAt: { type: Date, default: null },
    failureCode: { type: String, default: null },
  },
  { collection: 'utilisation_reports', timestamps: true }
);

reportSchema.index({ institutionId: 1, idempotencyKey: 1 }, { unique: true });
reportSchema.index({ institutionId: 1, status: 1, createdAt: -1 });

export const UtilisationReportModel = model<IUtilisationReport>(
  'UtilisationReport',
  reportSchema
);

export const UTILISATION_LEDGER_TYPES = [
  'RESERVED',
  'CONSUMED',
  'RELEASED',
  'STOCK_SNAPSHOT',
] as const;
export type UtilisationLedgerType = (typeof UTILISATION_LEDGER_TYPES)[number];

export interface IContributionStockLedger {
  institutionId: Types.ObjectId;
  contributionId: Types.ObjectId;
  reportId: Types.ObjectId;
  reservationId: string;
  transactionType: UtilisationLedgerType;
  quantity: number;
  actorUserId: Types.ObjectId;
  explanation?: string | null;
  destination?: string | null;
  eventKey: string;
  createdAt: Date;
}

const ledgerSchema = new Schema<IContributionStockLedger>(
  {
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true },
    contributionId: { type: Schema.Types.ObjectId, ref: 'Donation', required: true },
    reportId: { type: Schema.Types.ObjectId, ref: 'UtilisationReport', required: true },
    reservationId: { type: String, required: true },
    transactionType: { type: String, enum: UTILISATION_LEDGER_TYPES, required: true },
    quantity: { type: Number, min: 0, required: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    explanation: { type: String, trim: true, maxlength: 1000, default: null },
    destination: { type: String, trim: true, maxlength: 300, default: null },
    eventKey: { type: String, required: true, trim: true },
    createdAt: { type: Date, required: true, default: Date.now },
  },
  { collection: 'contribution_stock_ledger', versionKey: false }
);
ledgerSchema.index({ eventKey: 1 }, { unique: true });
ledgerSchema.index({ contributionId: 1, createdAt: 1 });
ledgerSchema.index({ reportId: 1, createdAt: 1 });

export const ContributionStockLedgerModel = model<IContributionStockLedger>(
  'ContributionStockLedger',
  ledgerSchema
);
