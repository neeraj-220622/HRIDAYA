import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { Types } from 'mongoose';
import { Donation } from '../../src/models/donation.model';
import {
  allocateUtilisationFifo,
  contributionAvailableQuantity,
  releaseContributionStockAtomic,
  reserveContributionStockAtomic,
} from '../../src/features/institution/i-utilisation.service';
import { UtilisationReportModel } from '../../src/features/institution/i-utilisation.model';
import { submitUtilisationReportSchema } from '../../src/features/institution/i-utilisation.validator';
import { assignmentDecisionSchema, findingsSchema, reportReviewSchema } from '../../src/features/institution/i-impacttrack.validator';

const id = () => new Types.ObjectId();
const q = (values: Partial<{
  utilized: number;
  damaged: number;
  transferred: number;
  unaccounted: number;
  inStock: number;
}> = {}) => ({
  utilized: values.utilized ?? 0,
  damaged: values.damaged ?? 0,
  transferred: values.transferred ?? 0,
  unaccounted: values.unaccounted ?? 0,
  inStock: values.inStock ?? 0,
});

test('FIFO allocation across donors creates contribution-level attribution', () => {
  const contributions = [40, 30, 30].map((receivedQuantity) => ({
    _id: id(), receivedQuantity, utilisationReservedQuantity: 0, utilisationConsumedQuantity: 0,
  }));
  const lines = allocateUtilisationFifo(contributions, q({ utilized: 45, inStock: 55 }), (cid) => `r:${cid}`);
  assert.deepEqual(lines.map((line) => line.utilized), [40, 5, 0]);
  assert.deepEqual(lines.map((line) => line.inStock), [0, 25, 30]);
  assert.deepEqual(lines.map((line) => line.reservedQuantity), [40, 5, 0]);
});

test('multiple partial reports reserve pending quantities and can report remaining stock', () => {
  const contributionId = id();
  const stock = [{
    _id: contributionId,
    receivedQuantity: 100,
    utilisationReservedQuantity: 35,
    utilisationConsumedQuantity: 0,
  }];
  assert.equal(contributionAvailableQuantity(stock[0]), 65);
  const second = allocateUtilisationFifo(stock, q({ utilized: 20, inStock: 45 }), (cid) => `second:${cid}`);
  assert.equal(second[0].reservedQuantity, 20);
  assert.equal(second[0].inStock, 45);
  assert.equal(contributionAvailableQuantity({
    receivedQuantity: 100,
    utilisationReservedQuantity: 55,
    utilisationConsumedQuantity: 0,
  }), 45);
});

test('over-utilisation and quantities exceeding confirmed received stock are rejected', () => {
  const item = { _id: id(), receivedQuantity: 4, utilisationReservedQuantity: 1, utilisationConsumedQuantity: 1 };
  assert.throws(
    () => allocateUtilisationFifo([item], q({ utilized: 2.01 }), (cid) => cid),
    (error: unknown) => (error as { code?: string }).code === 'UTILISATION_QUANTITY_EXCEEDS_STOCK'
  );
  assert.equal(contributionAvailableQuantity({ receivedQuantity: 2, utilisationReservedQuantity: 0, utilisationConsumedQuantity: 0 }), 2);
});

test('IN_STOCK is allocated as a snapshot but does not reserve or consume quantity', () => {
  const line = allocateUtilisationFifo(
    [{ _id: id(), receivedQuantity: 12, utilisationReservedQuantity: 0, utilisationConsumedQuantity: 0 }],
    q({ inStock: 12 }),
    (cid) => cid
  )[0];
  assert.equal(line.inStock, 12);
  assert.equal(line.reservedQuantity, 0);
});

test('consuming categories and stock snapshots together cannot exceed eligible stock', () => {
  const item = [{ _id: id(), receivedQuantity: 10, utilisationReservedQuantity: 2, utilisationConsumedQuantity: 1 }];
  assert.throws(
    () => allocateUtilisationFifo(item, q({ utilized: 3, inStock: 5 }), (cid) => cid),
    (error: unknown) => (error as { code?: string }).code === 'UTILISATION_QUANTITY_EXCEEDS_STOCK'
  );
});

test('validation requires explanations for damaged, transferred and unaccounted goods', () => {
  const base = {
    reportDate: '2026-12-15', location: 'Ward 8 community hall', description: 'December distribution report',
    quantities: q({ damaged: 1, transferred: 1, unaccounted: 1 }),
    needId: id().toString(), needItemId: id().toString(), unit: 'pieces',
  };
  assert.equal(submitUtilisationReportSchema.safeParse(base).success, false);
  const valid = submitUtilisationReportSchema.safeParse({
    ...base,
    damagedExplanation: 'Three notebooks were water damaged.',
    transferDestination: 'Partner school in Ward 8',
    transferExplanation: 'The partner had an authorised shortfall.',
    unaccountedExplanation: 'Stock count is underway; discrepancy flagged.',
  });
  assert.equal(valid.success, true);
});

test('direct offer reports require a deterministic item selector', () => {
  const parsed = submitUtilisationReportSchema.safeParse({
    reportDate: '2026-12-15', location: 'Institution activity room', description: 'Monthly item report',
    quantities: q({ utilized: 1 }), unit: 'pieces',
  });
  assert.equal(parsed.success, false);
});

test('report schema has a unique institution idempotency index', () => {
  const uniqueKey = UtilisationReportModel.schema.indexes().find(([fields, options]) =>
    (fields as Record<string, number>).institutionId === 1 &&
    (fields as Record<string, number>).idempotencyKey === 1 &&
    (options as { unique?: boolean }).unique === true
  );
  assert.ok(uniqueKey);
});

test('conditional stock reservation cannot reserve beyond receivedQuantity under concurrency', async () => {
  const contributionId = id();
  const institutionId = id();
  const reportIds = [id(), id()];
  const reservationIds = reportIds.map((reportId) => `report:${reportId}`);
  let reserved = 0;
  let consumed = 0;
  const reservations = new Set<string>();
  mock.method(Donation, 'updateOne', async (filter: Record<string, unknown>, update: Record<string, unknown>) => {
    assert.equal(String(filter._id), String(contributionId));
    assert.equal(String(filter.institutionId), String(institutionId));
    assert.deepEqual(filter.status, { $in: ['RECEIPT_CONFIRMED', 'RECEIVED'] });
    assert.ok(filter.$expr, 'uses a database-side available stock predicate');
    const push = update.$push as { utilisationReservations: { reservationId: string; quantity: number } };
    const candidate = push.utilisationReservations;
    if (reservations.has(candidate.reservationId) || 10 - reserved - consumed < candidate.quantity) {
      return { modifiedCount: 0 };
    }
    reservations.add(candidate.reservationId);
    reserved += candidate.quantity;
    return { modifiedCount: 1 };
  });

  const outcomes = await Promise.all(reportIds.map((reportId, index) => reserveContributionStockAtomic({
    contributionId, institutionId, reportId, reservationId: reservationIds[index], quantity: 7,
  })));
  assert.equal(outcomes.filter(Boolean).length, 1);
  assert.equal(reserved, 7);
  assert.ok(reserved + consumed <= 10);
});

test('reservation identifiers make retries idempotent', async () => {
  const contributionId = id();
  const institutionId = id();
  const reportId = id();
  let reserved = 0;
  let didReserve = false;
  mock.method(Donation, 'updateOne', async (_filter: Record<string, unknown>, update: Record<string, unknown>) => {
    const reservationId = (update.$push as { utilisationReservations: { reservationId: string } }).utilisationReservations.reservationId;
    if (didReserve && reservationId === `${reportId}:${contributionId}`) return { modifiedCount: 0 };
    didReserve = true;
    reserved += 3;
    return { modifiedCount: 1 };
  });
  const args = { contributionId, institutionId, reportId, reservationId: `${reportId}:${contributionId}`, quantity: 3 };
  assert.equal(await reserveContributionStockAtomic(args), true);
  assert.equal(await reserveContributionStockAtomic(args), false);
  assert.equal(reserved, 3);
});

test('rejected-report release is conditional, idempotent and cannot make stock negative', async () => {
  const contributionId = id();
  const institutionId = id();
  let reserved = 2;
  let state: 'RESERVED' | 'RELEASED' = 'RESERVED';
  mock.method(Donation, 'updateOne', async (filter: Record<string, unknown>, update: Record<string, unknown>) => {
    assert.equal(String(filter._id), String(contributionId));
    assert.equal(String(filter.institutionId), String(institutionId));
    if (state !== 'RESERVED' || reserved < 2) return { modifiedCount: 0 };
    state = 'RELEASED';
    reserved -= 2;
    assert.deepEqual(update.$inc, { utilisationReservedQuantity: -2 });
    return { modifiedCount: 1 };
  });
  const args = { contributionId, institutionId, reservationId: `r:${contributionId}`, quantity: 2 };
  assert.equal(await releaseContributionStockAtomic(args), true);
  assert.equal(await releaseContributionStockAtomic(args), false);
  assert.equal(reserved, 0);
});

test('reservation query excludes unconfirmed or foreign contributions', async () => {
  const contributionId = id();
  const institutionId = id();
  let captured: Record<string, unknown> | undefined;
  mock.method(Donation, 'updateOne', async (filter: Record<string, unknown>) => {
    captured = filter;
    return { modifiedCount: 0 };
  });
  await reserveContributionStockAtomic({
    contributionId, institutionId, reportId: id(), reservationId: 'r1', quantity: 1,
  });
  assert.deepEqual(captured?.status, { $in: ['RECEIPT_CONFIRMED', 'RECEIVED'] });
  assert.deepEqual(captured?.receiptConfirmedAt, { $ne: null });
  assert.equal(String(captured?.institutionId), String(institutionId));
});

test('ImpactTrack rejects report rejection, clarification, and escalation without remarks', () => {
  for (const action of ['REJECT', 'REQUEST_CLARIFICATION', 'ESCALATE'] as const) {
    assert.equal(reportReviewSchema.safeParse({ action }).success, false);
  }
  assert.equal(reportReviewSchema.safeParse({ action: 'APPROVE' }).success, true);
});

test('verification partner physical findings require a record of what was inspected', () => {
  assert.equal(findingsSchema.safeParse({ inspectionMethod: 'PHYSICAL', findings: 'Items appeared as reported.', recommendation: 'SUPPORTS_CLAIM' }).success, false);
  assert.equal(findingsSchema.safeParse({ inspectionMethod: 'PHYSICAL', findings: 'Items appeared as reported.', inspectedDetails: 'Counted the cartons and sampled the contents.', recommendation: 'SUPPORTS_CLAIM' }).success, true);
});

test('verification partner assignment decisions validate action and decline reason input', () => {
  assert.equal(assignmentDecisionSchema.safeParse({ action: 'ACCEPT' }).success, true);
  assert.equal(assignmentDecisionSchema.safeParse({ action: 'DECLINE' }).success, false);
  assert.equal(assignmentDecisionSchema.safeParse({ action: 'DECLINE', reason: 'Outside my service area.' }).success, true);
});

test.afterEach(() => mock.restoreAll());
