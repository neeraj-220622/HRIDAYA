import crypto from 'node:crypto';
import mongoose, { ClientSession, Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import { Donation } from '../../models/donation.model';
import { requireApprovedInstitutionContext } from './i-institution.service';
import { User } from '../../models/user.model';
import { createNotificationSafe } from '../notifications/notification.service';
import { ImpactAuditModel } from './i-impacttrack.models';
import {
  ContributionStockLedgerModel,
  IUtilisationAllocation,
  IUtilisationQuantities,
  IUtilisationReport,
  UtilisationReportModel,
} from './i-utilisation.model';
import { StockQuery, SubmitUtilisationReportInput } from './i-utilisation.validator';

type ContributionStock = {
  _id: Types.ObjectId;
  institutionId: Types.ObjectId;
  needId?: Types.ObjectId | null;
  needItemId?: Types.ObjectId | null;
  donationKind?: string;
  itemName?: string | null;
  category?: string;
  unit: string;
  status: string;
  receivedQuantity?: number | null;
  receiptConfirmedAt?: Date | null;
  utilisationReservedQuantity?: number;
  utilisationConsumedQuantity?: number;
};

type ReportInput = SubmitUtilisationReportInput & { idempotencyKey: string };
type Reservation = { contributionId: Types.ObjectId; quantity: number; reservationId: string };

const CONSUMING_KEYS = ['utilized', 'damaged', 'transferred', 'unaccounted'] as const;
type ConsumingKey = (typeof CONSUMING_KEYS)[number];

function sumReported(values: IUtilisationQuantities): number {
  return Number(
    (values.utilized + values.damaged + values.transferred + values.unaccounted + values.inStock).toFixed(2)
  );
}

function roundQuantity(value: number): number {
  return Number(value.toFixed(2));
}

export function contributionAvailableQuantity(contribution: {
  receivedQuantity?: number | null;
  utilisationReservedQuantity?: number;
  utilisationConsumedQuantity?: number;
}): number {
  const received = contribution.receivedQuantity ?? 0;
  return Math.max(
    0,
    roundQuantity(
      received - (contribution.utilisationReservedQuantity ?? 0) -
        (contribution.utilisationConsumedQuantity ?? 0)
    )
  );
}

export function allocateUtilisationFifo<T extends {
  _id: Types.ObjectId | string;
  receivedQuantity?: number | null;
  utilisationReservedQuantity?: number;
  utilisationConsumedQuantity?: number;
}>(
  stock: readonly T[],
  quantities: IUtilisationQuantities,
  makeReservationId: (contributionId: string) => string
): IUtilisationAllocation[] {
  const availableByContribution = stock.map((item) => ({
    item,
    available: contributionAvailableQuantity(item),
  }));
  const totalAvailable = roundQuantity(
    availableByContribution.reduce((sum, row) => sum + row.available, 0)
  );
  if (sumReported(quantities) > totalAvailable + 1e-8) {
    throw new AppError(
      `Reported quantity (${sumReported(quantities)}) exceeds available stock (${totalAvailable})`,
      409,
      'UTILISATION_QUANTITY_EXCEEDS_STOCK'
    );
  }

  const allocations = new Map<string, IUtilisationAllocation>();
  const ensureLine = (id: string): IUtilisationAllocation => {
    let line = allocations.get(id);
    if (!line) {
      line = {
        contributionId: new Types.ObjectId(id),
        utilized: 0,
        damaged: 0,
        transferred: 0,
        unaccounted: 0,
        inStock: 0,
        reservedQuantity: 0,
        reservationId: makeReservationId(id),
      };
      allocations.set(id, line);
    }
    return line;
  };

  // Deterministic disposition order, then a non-consuming FIFO stock snapshot.
  for (const key of CONSUMING_KEYS) {
    let left = quantities[key];
    for (const row of availableByContribution) {
      if (left <= 0) break;
      const allocated = Math.min(row.available, left);
      if (allocated <= 0) continue;
      const line = ensureLine(String(row.item._id));
      line[key] = roundQuantity(line[key] + allocated);
      line.reservedQuantity = roundQuantity(line.reservedQuantity + allocated);
      row.available = roundQuantity(row.available - allocated);
      left = roundQuantity(left - allocated);
    }
    if (left > 1e-8) {
      throw new AppError('Available contribution stock changed; retry the report', 409, 'UTILISATION_STOCK_CHANGED');
    }
  }

  let inStockLeft = quantities.inStock;
  for (const row of availableByContribution) {
    if (inStockLeft <= 0) break;
    const allocated = Math.min(row.available, inStockLeft);
    if (allocated <= 0) continue;
    const line = ensureLine(String(row.item._id));
    line.inStock = roundQuantity(line.inStock + allocated);
    row.available = roundQuantity(row.available - allocated);
    inStockLeft = roundQuantity(inStockLeft - allocated);
  }
  if (inStockLeft > 1e-8) {
    throw new AppError('Available contribution stock changed; retry the report', 409, 'UTILISATION_STOCK_CHANGED');
  }
  return Array.from(allocations.values());
}

function isUnsupportedTransaction(error: unknown): boolean {
  return error instanceof Error &&
    /Transaction numbers are only allowed on a replica set|does not support transactions|replica set member or mongos/i.test(error.message);
}

function createFingerprint(input: ReportInput): string {
  const { idempotencyKey: _key, ...payload } = input;
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function contributionFilter(institutionId: Types.ObjectId, selector: StockQuery | ReportInput) {
  const filter: Record<string, unknown> = {
    institutionId,
    status: { $in: ['RECEIPT_CONFIRMED', 'RECEIVED'] },
    receiptConfirmedAt: { $ne: null },
    receivedQuantity: { $gt: 0 },
  };
  if (selector.needId) {
    filter.needId = new Types.ObjectId(selector.needId);
    if (selector.needItemId) filter.needItemId = new Types.ObjectId(selector.needItemId);
  } else if (selector.itemName || selector.category) {
    filter.donationKind = 'DIRECT_OFFER';
  }
  if (selector.itemName) filter.itemName = selector.itemName;
  if (selector.category) filter.category = selector.category;
  if (selector.unit) filter.unit = selector.unit;
  return filter;
}

async function initializeCounters(contributions: readonly ContributionStock[], session?: ClientSession): Promise<void> {
  for (const contribution of contributions) {
    const base = {
      _id: contribution._id,
      institutionId: contribution.institutionId,
      status: { $in: ['RECEIPT_CONFIRMED', 'RECEIVED'] },
      receiptConfirmedAt: { $ne: null },
    };
    const options = session ? { session } : undefined;
    if (typeof contribution.utilisationReservedQuantity !== 'number') {
      await Donation.updateOne(
        { ...base, utilisationReservedQuantity: { $exists: false } },
        { $set: { utilisationReservedQuantity: 0 } },
        options
      );
    }
    if (typeof contribution.utilisationConsumedQuantity !== 'number') {
      await Donation.updateOne(
        { ...base, utilisationConsumedQuantity: { $exists: false } },
        { $set: { utilisationConsumedQuantity: 0 } },
        options
      );
    }
    if (!Array.isArray((contribution as ContributionStock & { utilisationReservations?: unknown }).utilisationReservations)) {
      await Donation.updateOne(
        { ...base, utilisationReservations: { $exists: false } },
        { $set: { utilisationReservations: [] } },
        options
      );
    }
  }
}

async function loadEligibleStock(
  institutionId: Types.ObjectId,
  selector: StockQuery | ReportInput,
  session?: ClientSession
): Promise<ContributionStock[]> {
  const query = Donation.find(contributionFilter(institutionId, selector))
    .sort({ receiptConfirmedAt: 1, _id: 1 });
  if (session) query.session(session);
  return (await query.lean()) as unknown as ContributionStock[];
}

function safeReport(report: IUtilisationReport | Record<string, unknown>) {
  const value = report as unknown as Record<string, unknown>;
  return {
    id: String(value._id),
    reportDate: value.reportDate,
    location: value.location,
    description: value.description,
    selector: value.selector,
    status: value.status,
    verificationLevel: value.verificationLevel,
    quantities: value.quantities,
    explanations: value.explanations,
    reviewFlags: value.reviewFlags,
    allocations: (value.allocations as Array<Record<string, unknown>> ?? []).map((line) => ({
      contributionId: String(line.contributionId),
      utilized: line.utilized,
      damaged: line.damaged,
      transferred: line.transferred,
      unaccounted: line.unaccounted,
      inStock: line.inStock,
    })),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

async function notifyImpactTrackReport(report: ReturnType<typeof safeReport>, duplicate: boolean) {
  if (duplicate) return;
  try {
    const reportId = new Types.ObjectId(report.id);
    const source = await UtilisationReportModel.findById(reportId).select('reportingUserId').lean();
    if (source) await ImpactAuditModel.create({ entityType: 'REPORT', entityId: reportId, reportId, actorUserId: source.reportingUserId, actorRole: 'INSTITUTION_REPRESENTATIVE', action: 'REPORT_SUBMITTED', toValue: 'SUBMITTED', createdAt: new Date() });
    const [admins, donorIds] = await Promise.all([
      User.find({ role: 'ADMIN', isActive: true }).select('_id').lean(),
      Donation.find({ _id: { $in: report.allocations.map((line) => line.contributionId) } }).distinct('donorId'),
    ]);
    await Promise.all([
      ...admins.map((admin) => createNotificationSafe({
        recipientUserId: String(admin._id), eventKey: `impact-report-submitted:${report.id}:${String(admin._id)}`,
        eventType: 'UTILISATION_REPORT_SUBMITTED', toastType: 'WARNING', title: 'Utilisation report submitted',
        message: 'An institution submitted a new ImpactTrack utilisation report.', relatedRequestId: reportId,
        destinationPath: `/impacttrack?reportId=${report.id}`,
      })),
      ...donorIds.map((donorId) => createNotificationSafe({
        recipientUserId: String(donorId), eventKey: `impact-report-submitted:${report.id}:${String(donorId)}`,
        eventType: 'UTILISATION_REPORT_SUBMITTED', toastType: 'INFO', title: 'Utilisation update received',
        message: 'An institution submitted a utilisation update for a contribution you made.', relatedRequestId: reportId,
        destinationPath: '/donor?tab=giving',
      })),
    ]);
  } catch {
    // Notification delivery must not roll back an already persisted quantity reservation.
  }
}

async function writeLedger(params: {
  institutionId: Types.ObjectId;
  actorUserId: Types.ObjectId;
  reportId: Types.ObjectId;
  allocations: IUtilisationAllocation[];
  input: ReportInput;
  type: 'RESERVED' | 'STOCK_SNAPSHOT';
  session?: ClientSession;
}): Promise<void> {
  const rows = params.allocations.flatMap((line) => {
    const rowsForLine = [];
    if (params.type === 'RESERVED' && line.reservedQuantity > 0) {
      rowsForLine.push({
        institutionId: params.institutionId,
        contributionId: line.contributionId,
        reportId: params.reportId,
        reservationId: line.reservationId,
        transactionType: 'RESERVED' as const,
        quantity: line.reservedQuantity,
        actorUserId: params.actorUserId,
        explanation: [params.input.damagedExplanation, params.input.transferExplanation, params.input.unaccountedExplanation].filter(Boolean).join('\n') || null,
        destination: params.input.transferDestination ?? null,
        eventKey: `${line.reservationId}:RESERVED`,
      });
    }
    if (params.type === 'STOCK_SNAPSHOT' && line.inStock > 0) {
      rowsForLine.push({
        institutionId: params.institutionId,
        contributionId: line.contributionId,
        reportId: params.reportId,
        reservationId: line.reservationId,
        transactionType: 'STOCK_SNAPSHOT' as const,
        quantity: line.inStock,
        actorUserId: params.actorUserId,
        explanation: null,
        destination: null,
        eventKey: `${line.reservationId}:STOCK_SNAPSHOT`,
      });
    }
    return rowsForLine;
  });
  if (rows.length) await ContributionStockLedgerModel.insertMany(rows, { ordered: true, ...(params.session ? { session: params.session } : {}) });
}

export async function reserveContributionStockAtomic(params: {
  contributionId: Types.ObjectId;
  institutionId: Types.ObjectId;
  reportId: Types.ObjectId;
  reservationId: string;
  quantity: number;
  session?: ClientSession;
}): Promise<boolean> {
  const result = await Donation.updateOne(
    {
      _id: params.contributionId,
      institutionId: params.institutionId,
      status: { $in: ['RECEIPT_CONFIRMED', 'RECEIVED'] },
      receiptConfirmedAt: { $ne: null },
      receivedQuantity: { $gte: params.quantity },
      utilisationReservations: { $not: { $elemMatch: { reservationId: params.reservationId } } },
      $expr: {
        $gte: [
          {
            $subtract: [
              '$receivedQuantity',
              { $add: ['$utilisationReservedQuantity', '$utilisationConsumedQuantity'] },
            ],
          },
          params.quantity,
        ],
      },
    },
    {
      $inc: { utilisationReservedQuantity: params.quantity },
      $push: {
        utilisationReservations: {
          reportId: params.reportId,
          reservationId: params.reservationId,
          quantity: params.quantity,
          status: 'RESERVED',
          createdAt: new Date(),
        },
      },
    },
    params.session ? { session: params.session } : undefined
  );
  return result.modifiedCount === 1;
}

export async function releaseContributionStockAtomic(params: {
  contributionId: Types.ObjectId;
  institutionId: Types.ObjectId;
  reservationId: string;
  quantity: number;
  session?: ClientSession;
}): Promise<boolean> {
  const result = await Donation.updateOne(
    {
      _id: params.contributionId,
      institutionId: params.institutionId,
      utilisationReservations: {
        $elemMatch: { reservationId: params.reservationId, status: 'RESERVED' },
      },
      utilisationReservedQuantity: { $gte: params.quantity },
    },
    {
      $inc: { utilisationReservedQuantity: -params.quantity },
      $set: { 'utilisationReservations.$.status': 'RELEASED' },
    },
    params.session ? { session: params.session } : undefined
  );
  return result.modifiedCount === 1;
}

async function executeSubmission(params: {
  institutionId: Types.ObjectId;
  actorUserId: Types.ObjectId;
  input: ReportInput;
  fingerprint: string;
  session?: ClientSession;
  compensate?: boolean;
}): Promise<{ report: IUtilisationReport; duplicate: boolean }> {
  const existing = await UtilisationReportModel.findOne({
    institutionId: params.institutionId,
    idempotencyKey: params.input.idempotencyKey,
  }).session(params.session ?? null);
  if (existing) {
    if (existing.requestFingerprint !== params.fingerprint) {
      throw new AppError('Idempotency key was already used for a different report', 409, 'IDEMPOTENCY_KEY_REUSED');
    }
    if (existing.status === 'SUBMITTED' || existing.status === 'NEEDS_INFORMATION' || existing.status === 'APPROVED') {
      return { report: existing.toObject() as unknown as IUtilisationReport, duplicate: true };
    }
    throw new AppError('A report with this idempotency key is already being processed or failed; submit with a new key after checking report history', 409, 'IDEMPOTENCY_REQUEST_IN_PROGRESS');
  }

  let stock = await loadEligibleStock(params.institutionId, params.input, params.session);
  await initializeCounters(stock, params.session);
  stock = await loadEligibleStock(params.institutionId, params.input, params.session);
  if (!stock.length) {
    throw new AppError('No confirmed contribution stock matches this item', 404, 'UTILISATION_STOCK_NOT_FOUND');
  }
  const available = stock.reduce((sum, item) => sum + contributionAvailableQuantity(item), 0);
  const reported = sumReported(params.input.quantities);
  if (reported > available + 1e-8) {
    throw new AppError(`Reported quantity (${reported}) exceeds available stock (${roundQuantity(available)})`, 409, 'UTILISATION_QUANTITY_EXCEEDS_STOCK');
  }

  const reportId = new Types.ObjectId();
  const allocations = allocateUtilisationFifo(stock, params.input.quantities, (contributionId) => `${reportId.toString()}:${contributionId}`);
  const reviewFlags: string[] = [];
  const dispositionTotal = CONSUMING_KEYS.reduce((sum, key) => sum + params.input.quantities[key], 0);
  if (params.input.quantities.unaccounted > 0) reviewFlags.push('UNACCOUNTED_QUANTITY');
  if (dispositionTotal >= 100 || (available > 0 && dispositionTotal / available >= 0.75)) reviewFlags.push('LARGE_SHARE_OF_AVAILABLE_STOCK');
  if (dispositionTotal > 0 && params.input.quantities.damaged / dispositionTotal >= 0.2) reviewFlags.push('HIGH_DAMAGED_QUANTITY_RATIO');
  const selectorFilter = params.input.needId
    ? { 'selector.needId': new Types.ObjectId(params.input.needId), 'selector.needItemId': params.input.needItemId ? new Types.ObjectId(params.input.needItemId) : null }
    : { 'selector.itemName': params.input.itemName, 'selector.category': params.input.category, 'selector.unit': params.input.unit };
  const recentReport = await UtilisationReportModel.exists({ institutionId: params.institutionId, ...selectorFilter, createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, status: { $in: ['SUBMITTED', 'NEEDS_INFORMATION', 'APPROVED'] } });
  if (recentReport) reviewFlags.push('REPEATED_REPORT_WITHIN_24_HOURS');
  const reportData = {
    _id: reportId,
    institutionId: params.institutionId,
    reportingUserId: params.actorUserId,
    reportDate: params.input.reportDate,
    location: params.input.location,
    description: params.input.description,
    selector: {
      needId: params.input.needId ? new Types.ObjectId(params.input.needId) : null,
      needItemId: params.input.needItemId ? new Types.ObjectId(params.input.needItemId) : null,
      itemName: params.input.itemName ?? null,
      category: params.input.category ?? null,
      unit: params.input.unit,
    },
    status: 'PROCESSING' as const,
    verificationLevel: 'INSTITUTION_REPORTED' as const,
    quantities: params.input.quantities,
    explanations: {
      damaged: params.input.damagedExplanation ?? null,
      transferDestination: params.input.transferDestination ?? null,
      transfer: params.input.transferExplanation ?? null,
      unaccounted: params.input.unaccountedExplanation ?? null,
    },
    reviewFlags,
    allocations,
    idempotencyKey: params.input.idempotencyKey,
    requestFingerprint: params.fingerprint,
    processingStartedAt: new Date(),
  };
  const created = await UtilisationReportModel.create([reportData], {
    ...(params.session ? { session: params.session } : {}),
  });
  const report = created[0];
  const reserved: Reservation[] = [];

  try {
    for (const line of allocations) {
      if (line.reservedQuantity <= 0) continue;
      const reservedOk = await reserveContributionStockAtomic({
        contributionId: line.contributionId,
        institutionId: params.institutionId,
        reportId,
        reservationId: line.reservationId,
        quantity: line.reservedQuantity,
        session: params.session,
      });
      if (!reservedOk) {
        throw new AppError('Contribution stock changed while the report was being submitted; retry', 409, 'UTILISATION_STOCK_CHANGED');
      }
      reserved.push({ contributionId: line.contributionId, quantity: line.reservedQuantity, reservationId: line.reservationId });
    }

    await writeLedger({
      institutionId: params.institutionId,
      actorUserId: params.actorUserId,
      reportId,
      allocations,
      input: params.input,
      type: 'RESERVED',
      session: params.session,
    });
    await writeLedger({
      institutionId: params.institutionId,
      actorUserId: params.actorUserId,
      reportId,
      allocations,
      input: params.input,
      type: 'STOCK_SNAPSHOT',
      session: params.session,
    });
    const finalized = await UtilisationReportModel.findOneAndUpdate(
      { _id: reportId, status: 'PROCESSING' },
      { $set: { status: 'SUBMITTED', processingStartedAt: null } },
      { new: true, ...(params.session ? { session: params.session } : {}) }
    );
    if (!finalized) throw new AppError('Unable to finalize utilisation report', 500, 'UTILISATION_REPORT_FINALIZATION_FAILED');
    return { report: finalized.toObject() as unknown as IUtilisationReport, duplicate: false };
  } catch (error) {
    if (params.compensate && reserved.length) {
      try {
        for (const reservation of reserved) {
          const released = await releaseContributionStockAtomic({
            contributionId: reservation.contributionId,
            institutionId: params.institutionId,
            reservationId: reservation.reservationId,
            quantity: reservation.quantity,
          });
          if (!released) throw new Error('Could not safely release a partial utilisation reservation');
        }
        for (const reservation of reserved) {
          await ContributionStockLedgerModel.create({
            institutionId: params.institutionId,
            contributionId: reservation.contributionId,
            reportId,
            reservationId: reservation.reservationId,
            transactionType: 'RELEASED',
            quantity: reservation.quantity,
            actorUserId: params.actorUserId,
            eventKey: `${reservation.reservationId}:ROLLBACK`,
          });
        }
        await UtilisationReportModel.updateOne({ _id: reportId, status: 'PROCESSING' }, { $set: { status: 'FAILED', failureCode: 'RESERVATION_ROLLED_BACK' } });
      } catch {
        // Leave PROCESSING and the successful reservation rows in place. They remain unavailable,
        // so a failed compensation can never create spendable stock or over-consumption.
        await UtilisationReportModel.updateOne({ _id: reportId }, { $set: { failureCode: 'RESERVATION_RECONCILIATION_REQUIRED' } }).catch(() => undefined);
      }
    }
    throw error;
  }
}

export async function getInstitutionUtilisationStock(authenticatedUserId: string, query: StockQuery = {}) {
  const context = await requireApprovedInstitutionContext(authenticatedUserId);
  let stock = await loadEligibleStock(context.institutionObjectId, query);
  await initializeCounters(stock);
  stock = await loadEligibleStock(context.institutionObjectId, query);
  return {
    contributions: stock.map((item) => ({
      contributionId: String(item._id),
      needId: item.needId ? String(item.needId) : null,
      needItemId: item.needItemId ? String(item.needItemId) : null,
      itemName: item.itemName ?? null,
      category: item.category ?? null,
      unit: item.unit,
      receivedQuantity: item.receivedQuantity ?? 0,
      reservedQuantity: item.utilisationReservedQuantity ?? 0,
      consumedQuantity: item.utilisationConsumedQuantity ?? 0,
      availableQuantity: contributionAvailableQuantity(item),
      receiptConfirmedAt: item.receiptConfirmedAt,
    })),
    totals: {
      received: roundQuantity(stock.reduce((sum, item) => sum + (item.receivedQuantity ?? 0), 0)),
      reserved: roundQuantity(stock.reduce((sum, item) => sum + (item.utilisationReservedQuantity ?? 0), 0)),
      consumed: roundQuantity(stock.reduce((sum, item) => sum + (item.utilisationConsumedQuantity ?? 0), 0)),
      available: roundQuantity(stock.reduce((sum, item) => sum + contributionAvailableQuantity(item), 0)),
    },
  };
}

export async function submitInstitutionUtilisationReport(
  authenticatedUserId: string,
  rawInput: SubmitUtilisationReportInput,
  idempotencyKey?: string
) {
  const context = await requireApprovedInstitutionContext(authenticatedUserId);
  const key = (idempotencyKey ?? rawInput.idempotencyKey ?? '').trim();
  if (key.length < 8 || key.length > 128) {
    throw new AppError('A valid Idempotency-Key header is required', 400, 'INVALID_IDEMPOTENCY_KEY');
  }
  const input: ReportInput = { ...rawInput, idempotencyKey: key };
  const fingerprint = createFingerprint(input);

  if (mongoose.connection.readyState !== 1) {
    try {
      const result = await executeSubmission({
        institutionId: context.institutionObjectId,
        actorUserId: context.representativeObjectId,
        input,
        fingerprint,
        compensate: true,
      });
      const report = safeReport(result.report);
      await notifyImpactTrackReport(report, result.duplicate);
      return { report, duplicate: result.duplicate };
    } catch (error) {
      const duplicate = await resolveDuplicateKeySubmission(error, context.institutionObjectId, key, fingerprint);
      if (duplicate) return duplicate;
      throw error;
    }
  }

  let session: ClientSession | null = null;
  let transactionUnsupported = false;
  try {
    session = await mongoose.startSession();
    let result!: { report: IUtilisationReport; duplicate: boolean };
    await session.withTransaction(async () => {
      result = await executeSubmission({
        institutionId: context.institutionObjectId,
        actorUserId: context.representativeObjectId,
        input,
        fingerprint,
        session: session ?? undefined,
      });
    });
    const report = safeReport(result.report);
    await notifyImpactTrackReport(report, result.duplicate);
    return { report, duplicate: result.duplicate };
  } catch (error) {
    if (isUnsupportedTransaction(error)) {
      transactionUnsupported = true;
    } else {
      const duplicate = await resolveDuplicateKeySubmission(error, context.institutionObjectId, key, fingerprint);
      if (duplicate) return duplicate;
      throw error;
    }
  } finally {
    if (session) await session.endSession();
  }

  if (!transactionUnsupported) {
    throw new AppError('Unable to establish a safe utilisation accounting operation', 503, 'UTILISATION_ACCOUNTING_UNAVAILABLE');
  }

  try {
  const result = await executeSubmission({
    institutionId: context.institutionObjectId,
    actorUserId: context.representativeObjectId,
    input,
    fingerprint,
    compensate: true,
  });
  const report = safeReport(result.report);
  await notifyImpactTrackReport(report, result.duplicate);
  return { report, duplicate: result.duplicate };
  } catch (error) {
    const duplicate = await resolveDuplicateKeySubmission(error, context.institutionObjectId, key, fingerprint);
    if (duplicate) return duplicate;
    throw error;
  }
}

async function resolveDuplicateKeySubmission(
  error: unknown,
  institutionId: Types.ObjectId,
  idempotencyKey: string,
  fingerprint: string
): Promise<{ report: ReturnType<typeof safeReport>; duplicate: boolean } | null> {
  if (!(error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 11000)) {
    return null;
  }
  const existing = await UtilisationReportModel.findOne({ institutionId, idempotencyKey });
  if (!existing) return null;
  if (existing.requestFingerprint !== fingerprint) {
    throw new AppError('Idempotency key was already used for a different report', 409, 'IDEMPOTENCY_KEY_REUSED');
  }
  if (existing.status !== 'SUBMITTED' && existing.status !== 'NEEDS_INFORMATION' && existing.status !== 'APPROVED') {
    throw new AppError('A report with this idempotency key is already being processed or failed', 409, 'IDEMPOTENCY_REQUEST_IN_PROGRESS');
  }
  return { report: safeReport(existing.toObject() as unknown as IUtilisationReport), duplicate: true };
}

export async function listInstitutionUtilisationReports(authenticatedUserId: string) {
  const context = await requireApprovedInstitutionContext(authenticatedUserId);
  const reports = await UtilisationReportModel.find({
    institutionId: context.institutionObjectId,
    status: { $in: ['SUBMITTED', 'NEEDS_INFORMATION', 'APPROVED', 'REJECTED', 'ESCALATED'] },
  }).sort({ createdAt: -1 }).lean();
  return reports.map((report) => safeReport(report as unknown as IUtilisationReport));
}

/** Accounting-only transition hook for review integration; deliberately not routed in Phase 1. */
export async function transitionUtilisationReportAccountingStatus(
  reportId: string,
  nextStatus: 'NEEDS_INFORMATION' | 'APPROVED' | 'REJECTED',
  actorUserId: string
): Promise<void> {
  if (!Types.ObjectId.isValid(reportId) || !Types.ObjectId.isValid(actorUserId)) {
    throw new AppError('Invalid report or actor identifier', 400, 'INVALID_UTILISATION_ID');
  }
  const report = await UtilisationReportModel.findById(reportId);
  if (!report || !['SUBMITTED', 'NEEDS_INFORMATION', 'APPROVING', 'RELEASING'].includes(report.status)) {
    throw new AppError('Report cannot transition from its current status', 409, 'INVALID_UTILISATION_TRANSITION');
  }
  if (nextStatus === 'NEEDS_INFORMATION') {
    if (report.status === 'APPROVING' || report.status === 'RELEASING') {
      throw new AppError('Report accounting transition is already in progress', 409, 'INVALID_UTILISATION_TRANSITION');
    }
    report.status = nextStatus;
    await report.save();
    return;
  }

  const transitionStatus = nextStatus === 'REJECTED' ? 'RELEASING' : 'APPROVING';
  if (report.status !== transitionStatus) {
    if (report.status !== 'SUBMITTED' && report.status !== 'NEEDS_INFORMATION') {
      throw new AppError('Report accounting transition does not match its in-progress action', 409, 'INVALID_UTILISATION_TRANSITION');
    }
    const claimed = await UtilisationReportModel.findOneAndUpdate(
      { _id: report._id, status: report.status },
      { $set: { status: transitionStatus } },
      { new: true }
    );
    if (!claimed) throw new AppError('Report was updated concurrently', 409, 'INVALID_UTILISATION_TRANSITION');
  }

  for (const line of report.allocations) {
    if (line.reservedQuantity <= 0) continue;
    const currentContribution = await Donation.findById(line.contributionId)
      .select('utilisationReservations')
      .lean() as unknown as { utilisationReservations?: Array<{ reservationId: string; status: string }> } | null;
    const currentReservation = currentContribution?.utilisationReservations?.find(
      (entry) => entry.reservationId === line.reservationId
    );
    const targetReservationStatus = nextStatus === 'REJECTED' ? 'RELEASED' : 'CONSUMED';
    const alreadyResolved = currentReservation?.status === targetReservationStatus;
    if (!alreadyResolved && currentReservation?.status !== 'RESERVED') {
      throw new AppError('Report reservation is missing or already resolved', 409, 'UTILISATION_RESERVATION_STATE_INVALID');
    }
    if (!alreadyResolved && nextStatus === 'REJECTED') {
      const changed = await releaseContributionStockAtomic({
        contributionId: line.contributionId,
        institutionId: report.institutionId,
        reservationId: line.reservationId,
        quantity: line.reservedQuantity,
      });
      if (!changed) throw new AppError('Unable to release reserved stock safely', 409, 'UTILISATION_RELEASE_CONFLICT');
    } else if (!alreadyResolved) {
      const changed = await Donation.updateOne(
        {
          _id: line.contributionId,
          institutionId: report.institutionId,
          utilisationReservedQuantity: { $gte: line.reservedQuantity },
          utilisationReservations: { $elemMatch: { reservationId: line.reservationId, status: 'RESERVED' } },
        },
        {
          $inc: {
            utilisationReservedQuantity: -line.reservedQuantity,
            utilisationConsumedQuantity: line.reservedQuantity,
          },
          $set: { 'utilisationReservations.$.status': 'CONSUMED' },
        }
      );
      if (changed.modifiedCount !== 1) throw new AppError('Unable to consume reserved stock safely', 409, 'UTILISATION_CONSUME_CONFLICT');
    }
    const eventKey = `${line.reservationId}:${nextStatus}`;
    if (!(await ContributionStockLedgerModel.exists({ eventKey }))) {
      await ContributionStockLedgerModel.create({
        institutionId: report.institutionId,
        contributionId: line.contributionId,
        reportId: report._id,
        reservationId: line.reservationId,
        transactionType: nextStatus === 'REJECTED' ? 'RELEASED' : 'CONSUMED',
        quantity: line.reservedQuantity,
        actorUserId: new Types.ObjectId(actorUserId),
        eventKey,
      });
    }
  }
  report.status = nextStatus;
  if (nextStatus === 'APPROVED') report.verificationLevel = 'EVIDENCE_REVIEWED';
  await report.save();
}
