import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import { DonationImpactUpdateModel, ImpactEvidenceModel } from '../../src/features/institution/i-impacttrack.models';
import { donationImpactMessageSchema } from '../../src/features/institution/i-impacttrack.validator';
import { DEFAULT_DONATION_THANK_YOU, resolveDonationThankYouMessage } from '../../src/features/institution/i-impacttrack.service';
import { validateAndStoreImpactEvidence } from '../../src/features/institution/i-impacttrack-upload';
import type { Request } from 'express';

test('empty thank-you text uses the requested default and custom text is trimmed', () => {
  assert.equal(resolveDonationThankYouMessage(''), DEFAULT_DONATION_THANK_YOU);
  assert.equal(resolveDonationThankYouMessage('   '), DEFAULT_DONATION_THANK_YOU);
  assert.equal(resolveDonationThankYouMessage('  We appreciate your help.  '), 'We appreciate your help.');
  assert.equal(donationImpactMessageSchema.safeParse({ thankYouMessage: 'Thanks!' }).success, true);
  assert.equal(donationImpactMessageSchema.safeParse({ thankYouMessage: 'x'.repeat(1001) }).success, false);
  assert.equal(donationImpactMessageSchema.safeParse({ thankYouMessage: 'Thanks!', donorId: new Types.ObjectId().toString() }).success, false);
});

test('donation impact updates are append-only and idempotent per contribution key', () => {
  const indexes = DonationImpactUpdateModel.schema.indexes();
  assert.ok(indexes.some(([keys, options]) =>
    keys.donationId === 1 && keys.idempotencyKey === 1 && options.unique === true
  ));
  assert.equal(DonationImpactUpdateModel.schema.path('status')?.options.default, 'SENT');
  assert.equal(ImpactEvidenceModel.schema.path('donationId')?.options.ref, 'Donation');
});

test('photo evidence rejects a JPEG with an invalid file signature before storage', async () => {
  const req = {
    user: { id: new Types.ObjectId().toString() },
    file: { originalname: 'impact.jpg', mimetype: 'image/jpeg', buffer: Buffer.from('not an image'), size: 12 },
  } as unknown as Request;
  await assert.rejects(
    validateAndStoreImpactEvidence({ req, category: 'DISTRIBUTION_ACTIVITY', donationId: new Types.ObjectId().toString() }),
    (error: unknown) => Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'INVALID_EVIDENCE_SIGNATURE')
  );
});
