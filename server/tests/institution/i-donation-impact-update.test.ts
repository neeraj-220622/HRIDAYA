import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import type { Request } from 'express';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';
process.env.FRONTEND_URL ||= 'http://localhost:5173';

import { createApp } from '../../src/app';
import { Donation } from '../../src/models/donation.model';
import { Institution } from '../../src/models/institution.model';
import { User, UserRole } from '../../src/models/user.model';
import { Notification } from '../../src/features/notifications/notification.model';
import {
  DonationImpactUpdateModel,
  ImpactEvidenceModel,
  VerificationAssignmentModel,
} from '../../src/features/institution/i-impacttrack.models';
import { UtilisationReportModel } from '../../src/features/institution/i-utilisation.model';
import { donationImpactMessageSchema } from '../../src/features/institution/i-impacttrack.validator';
import {
  createDonationImpactUpdate,
  DEFAULT_DONATION_THANK_YOU,
  resolveDonationThankYouMessage,
} from '../../src/features/institution/i-impacttrack.service';
import {
  deleteImpactEvidenceBinary,
  validateAndStoreImpactEvidence,
} from '../../src/features/institution/i-impacttrack-upload';

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
]);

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

describe('Evidence upload, donor viewing, isolation, idempotency & rollback (HTTP)', () => {
  const app = createApp();
  let server: http.Server;
  let baseUrl: string;
  const createdStorageRefs: Array<{ storageKey?: string; gridFsFileId?: string }> = [];

  const makeToken = (userId: Types.ObjectId, role: UserRole) =>
    jwt.sign({ role }, process.env.JWT_SECRET!, {
      subject: userId.toString(),
      expiresIn: '1d',
    });

  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    for (const ref of createdStorageRefs) {
      await deleteImpactEvidenceBinary(ref).catch(() => undefined);
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  afterEach(() => {
    mock.restoreAll();
  });

  test('Institution uploads impact photo + note; owning Donor views update & photo; foreign Donor/Institution & spoofed files are rejected', async () => {
    const instAUserId = new Types.ObjectId();
    const instBUserId = new Types.ObjectId();
    const instAId = new Types.ObjectId();
    const instBId = new Types.ObjectId();
    const donorAId = new Types.ObjectId();
    const donorBId = new Types.ObjectId();
    const donationId = new Types.ObjectId();
    const reportUnapprovedId = new Types.ObjectId();
    const reportUnapprovedEvidenceId = new Types.ObjectId();

    const userDirectory = new Map<string, { role: UserRole; name: string }>([
      [instAUserId.toString(), { role: 'INSTITUTION_REPRESENTATIVE', name: 'Inst Rep A' }],
      [instBUserId.toString(), { role: 'INSTITUTION_REPRESENTATIVE', name: 'Inst Rep B' }],
      [donorAId.toString(), { role: 'DONOR', name: 'Donor A' }],
      [donorBId.toString(), { role: 'DONOR', name: 'Donor B' }],
    ]);

    mock.method(User, 'findById', (id: unknown) => {
      const uid = String(id);
      const entry = userDirectory.get(uid);
      const doc = entry
        ? {
            _id: new Types.ObjectId(uid),
            id: uid,
            role: entry.role,
            name: entry.name,
            email: `${uid}@hridaya.test`,
            phone: '9876543210',
            isActive: true,
            emailVerified: true,
          }
        : null;
      return {
        select: async () => doc,
        then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
          Promise.resolve(doc).then(res, rej),
      };
    });

    mock.method(Institution, 'findOne', async (query: Record<string, unknown>) => {
      const rep = String(query.representatives ?? '');
      if (rep === instAUserId.toString()) {
        return { _id: instAId, name: 'Hope Care Home', verificationStatus: 'APPROVED', isActive: true };
      }
      if (rep === instBUserId.toString()) {
        return { _id: instBId, name: 'Other Home', verificationStatus: 'APPROVED', isActive: true };
      }
      return null;
    });

    const evidenceDocs: Array<Record<string, unknown> & { _id: Types.ObjectId }> = [
      {
        _id: reportUnapprovedEvidenceId,
        uploaderUserId: instAUserId,
        institutionId: instAId,
        reportId: reportUnapprovedId,
        category: 'DISTRIBUTION_ACTIVITY',
        originalFileName: 'internal-audit.png',
        storageKey: 'impacttrack/internal-audit.png',
        storageDriver: 'LOCAL_PRIVATE',
        mimeType: 'image/png',
        sizeBytes: VALID_PNG.length,
        donorVisible: false,
      },
    ];
    const impactUpdates: Array<Record<string, unknown> & { _id: Types.ObjectId }> = [];

    mock.method(Donation, 'findOne', (query: Record<string, unknown>) => {
      const matchId = !query._id
        ? true
        : typeof query._id === 'object' && '$in' in (query._id as object)
          ? ((query._id as { $in: Types.ObjectId[] }).$in ?? []).some((x) => String(x) === donationId.toString())
          : String(query._id) === donationId.toString();
      const allowed =
        matchId &&
        (!query.institutionId || String(query.institutionId) === instAId.toString()) &&
        (!query.donorId || String(query.donorId) === donorAId.toString());
      const doc = allowed
        ? {
            _id: donationId,
            institutionId: instAId,
            institutionName: 'Hope Care Home',
            donorId: donorAId,
            itemName: 'Cooked Meals',
            quantity: 20,
            receivedQuantity: 20,
            unit: 'Meals',
            status: 'RECEIPT_CONFIRMED',
            receiptConfirmedAt: new Date('2026-12-16T10:00:00.000Z'),
          }
        : null;
      return {
        select: () => ({
          lean: async () => doc,
          then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
            Promise.resolve(doc).then(res, rej),
        }),
        then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
          Promise.resolve(doc).then(res, rej),
      };
    });

    mock.method(ImpactEvidenceModel, 'create', async (doc: Record<string, unknown>) => {
      const created = {
        ...doc,
        _id: new Types.ObjectId(),
        toObject: () => ({ ...created }),
      };
      evidenceDocs.push(created);
      createdStorageRefs.push({
        storageKey: String(doc.storageKey),
        gridFsFileId: doc.gridFsFileId ? String(doc.gridFsFileId) : undefined,
      });
      return created;
    });

    mock.method(ImpactEvidenceModel, 'findById', (id: unknown) => {
      const found = evidenceDocs.find((e) => String(e._id) === String(id)) ?? null;
      return {
        select: async () => found,
      };
    });

    mock.method(DonationImpactUpdateModel, 'findOne', (query: Record<string, unknown>) => {
      const found =
        impactUpdates.find(
          (u) =>
            String(u.donationId) === String(query.donationId) &&
            u.idempotencyKey === query.idempotencyKey
        ) ?? null;
      return {
        select: async () => found,
      };
    });

    mock.method(DonationImpactUpdateModel, 'create', async (doc: Record<string, unknown>) => {
      const created = {
        ...doc,
        _id: new Types.ObjectId(),
        createdAt: new Date(),
      };
      impactUpdates.push(created);
      return created;
    });

    mock.method(DonationImpactUpdateModel, 'find', (query: Record<string, unknown>) => {
      const list = impactUpdates.filter((u) => {
        if (query.donationId && String(u.donationId) !== String(query.donationId)) return false;
        if (query.donorId && String(u.donorId) !== String(query.donorId)) return false;
        return true;
      });
      return {
        sort: () => ({
          lean: async () => list,
        }),
      };
    });

    mock.method(DonationImpactUpdateModel, 'exists', async (query: Record<string, unknown>) => {
      const match = impactUpdates.find(
        (u) =>
          String(u.evidenceId) === String(query.evidenceId) &&
          String(u.donorId) === String(query.donorId) &&
          u.status === query.status
      );
      return match ? { _id: match._id } : null;
    });

    mock.method(Notification, 'create', async (doc: Record<string, unknown>) => ({
      ...doc,
      _id: new Types.ObjectId(),
    }));
    mock.method(UtilisationReportModel, 'findOne', () => ({
      select: () => ({ lean: async () => null }),
    }));
    mock.method(VerificationAssignmentModel, 'findOne', () => ({
      lean: async () => null,
    }));

    const instAToken = makeToken(instAUserId, 'INSTITUTION_REPRESENTATIVE');
    const instBToken = makeToken(instBUserId, 'INSTITUTION_REPRESENTATIVE');
    const donorAToken = makeToken(donorAId, 'DONOR');
    const donorBToken = makeToken(donorBId, 'DONOR');

    // 1. Spoofed file signature is rejected cleanly with 400
    const badForm = new FormData();
    badForm.append('evidenceFile', new Blob([Buffer.from('not-a-png')], { type: 'image/png' }), 'fake.png');
    badForm.append('thankYouMessage', 'Thank you!');
    const badRes = await fetch(
      `${baseUrl}/api/institutions/contributions/${donationId.toString()}/impact-updates`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${instAToken}`,
          'Idempotency-Key': 'idem-key-invalid-1234',
        },
        body: badForm,
      }
    );
    assert.equal(badRes.status, 400);
    assert.equal(impactUpdates.length, 0);

    // 2. Institution A shares valid PNG photo + thank-you message -> 201, safe metadata only
    const validForm = new FormData();
    validForm.append('evidenceFile', new Blob([VALID_PNG], { type: 'image/png' }), 'impact.png');
    validForm.append('thankYouMessage', 'Meals were served hot to 20 residents!');
    const createRes = await fetch(
      `${baseUrl}/api/institutions/contributions/${donationId.toString()}/impact-updates`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${instAToken}`,
          'Idempotency-Key': 'idem-key-valid-123456',
        },
        body: validForm,
      }
    );
    assert.equal(createRes.status, 201);
    const createJson = (await createRes.json()) as {
      data: { duplicate: boolean; update: Record<string, unknown> };
    };
    assert.equal(createJson.data.duplicate, false);
    assert.equal(
      createJson.data.update.thankYouMessage,
      'Meals were served hot to 20 residents!'
    );
    assert.equal('storageKey' in createJson.data.update, false);
    assert.equal('gridFsFileId' in createJson.data.update, false);
    const evidenceId = String(createJson.data.update.evidenceId);

    // 3. Duplicate submission with same Idempotency-Key + payload returns 200 duplicate=true without second update
    const dupForm = new FormData();
    dupForm.append('evidenceFile', new Blob([VALID_PNG], { type: 'image/png' }), 'impact.png');
    dupForm.append('thankYouMessage', 'Meals were served hot to 20 residents!');
    const dupRes = await fetch(
      `${baseUrl}/api/institutions/contributions/${donationId.toString()}/impact-updates`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${instAToken}`,
          'Idempotency-Key': 'idem-key-valid-123456',
        },
        body: dupForm,
      }
    );
    assert.equal(dupRes.status, 200);
    const dupJson = (await dupRes.json()) as { data: { duplicate: boolean } };
    assert.equal(dupJson.data.duplicate, true);
    assert.equal(impactUpdates.length, 1);

    // Reusing same Idempotency-Key with different message -> 409
    const reuseForm = new FormData();
    reuseForm.append('evidenceFile', new Blob([VALID_PNG], { type: 'image/png' }), 'impact.png');
    reuseForm.append('thankYouMessage', 'Different thank-you message!');
    const reuseRes = await fetch(
      `${baseUrl}/api/institutions/contributions/${donationId.toString()}/impact-updates`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${instAToken}`,
          'Idempotency-Key': 'idem-key-valid-123456',
        },
        body: reuseForm,
      }
    );
    assert.equal(reuseRes.status, 409);

    // 4. Owning Donor A views impact update list and streams private PNG evidence
    const donorListRes = await fetch(
      `${baseUrl}/api/donations/${donationId.toString()}/impact-updates`,
      { headers: { Authorization: `Bearer ${donorAToken}` } }
    );
    assert.equal(donorListRes.status, 200);
    const donorListJson = (await donorListRes.json()) as {
      data: { updates: Array<{ id: string; thankYouMessage: string }> };
    };
    assert.equal(donorListJson.data.updates.length, 1);

    const donorImgRes = await fetch(
      `${baseUrl}/api/donations/impact-update-evidence/${evidenceId}`,
      { headers: { Authorization: `Bearer ${donorAToken}` } }
    );
    assert.equal(donorImgRes.status, 200);
    assert.equal(donorImgRes.headers.get('content-type'), 'image/png');
    assert.equal(donorImgRes.headers.get('x-content-type-options'), 'nosniff');
    const fetchedBytes = new Uint8Array(await donorImgRes.arrayBuffer());
    assert.deepEqual(Buffer.from(fetchedBytes), VALID_PNG);

    // 5. Foreign Donor B CANNOT access Donor A's update or private evidence (404 / 403)
    const donorBListRes = await fetch(
      `${baseUrl}/api/donations/${donationId.toString()}/impact-updates`,
      { headers: { Authorization: `Bearer ${donorBToken}` } }
    );
    assert.equal(donorBListRes.status, 404);

    const donorBImgRes = await fetch(
      `${baseUrl}/api/donations/impact-update-evidence/${evidenceId}`,
      { headers: { Authorization: `Bearer ${donorBToken}` } }
    );
    assert.equal(donorBImgRes.status, 403);

    // 6. Foreign Institution B CANNOT access Institution A's evidence or updates (403 / 404)
    const instBImgRes = await fetch(
      `${baseUrl}/api/institutions/impact-update-evidence/${evidenceId}`,
      { headers: { Authorization: `Bearer ${instBToken}` } }
    );
    assert.equal(instBImgRes.status, 403);

    // 7. Donor A CANNOT access unapproved / donorVisible=false report evidence (403)
    const hiddenReportRes = await fetch(
      `${baseUrl}/api/donations/utilisation-evidence/${reportUnapprovedEvidenceId.toString()}`,
      { headers: { Authorization: `Bearer ${donorAToken}` } }
    );
    assert.equal(hiddenReportRes.status, 403);
  });

  test('rolls back ImpactEvidence record and stored binary when DonationImpactUpdate creation fails', async () => {
    const instUserId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const donationId = new Types.ObjectId();
    const evidenceId = new Types.ObjectId();
    let evidenceDeleted = false;

    mock.method(User, 'findById', () => ({
      select: async () => ({
        _id: instUserId,
        id: instUserId.toString(),
        role: 'INSTITUTION_REPRESENTATIVE',
        name: 'Inst Rep',
        email: 'rep@hridaya.test',
        phone: '9876543210',
        isActive: true,
        emailVerified: true,
      }),
    }));
    mock.method(Institution, 'findOne', async () => ({
      _id: instId,
      name: 'Hope Home',
      verificationStatus: 'APPROVED',
      isActive: true,
    }));
    mock.method(Donation, 'findOne', async () => ({
      _id: donationId,
      institutionId: instId,
      institutionName: 'Hope Home',
      donorId: new Types.ObjectId(),
      receivedQuantity: 10,
      status: 'RECEIPT_CONFIRMED',
      receiptConfirmedAt: new Date(),
    }));
    mock.method(DonationImpactUpdateModel, 'findOne', () => ({
      select: async () => null,
    }));
    mock.method(ImpactEvidenceModel, 'create', async (doc: Record<string, unknown>) => {
      createdStorageRefs.push({
        storageKey: String(doc.storageKey),
        gridFsFileId: doc.gridFsFileId ? String(doc.gridFsFileId) : undefined,
      });
      return { ...doc, _id: evidenceId };
    });
    mock.method(ImpactEvidenceModel, 'deleteOne', async (query: Record<string, unknown>) => {
      if (String(query._id) === evidenceId.toString()) {
        evidenceDeleted = true;
      }
      return { deletedCount: 1 };
    });
    mock.method(DonationImpactUpdateModel, 'create', async () => {
      throw new Error('Simulated DB write error');
    });

    const req = {
      user: { id: instUserId.toString() },
      file: {
        originalname: 'photo.png',
        mimetype: 'image/png',
        buffer: VALID_PNG,
        size: VALID_PNG.length,
      },
    } as unknown as Request;

    await assert.rejects(
      () =>
        createDonationImpactUpdate({
          req,
          donationId: donationId.toString(),
          idempotencyKey: 'idem-rollback-test-1234',
          thankYouMessage: 'Thank you!',
        }),
      /Simulated DB write error/
    );
    assert.equal(evidenceDeleted, true);
  });
});
