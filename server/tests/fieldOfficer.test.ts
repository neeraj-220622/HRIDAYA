import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import { Types } from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://localhost:27017/hridaya_test';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'test-jwt-secret-key-at-least-32-characters-long';
process.env.JWT_EXPIRES_IN = '1d';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.FIELD_OFFICER_URL = 'http://localhost:5175';

import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { signAuthToken } from '../src/services/auth.service';
import { User } from '../src/models/user.model';
import { Institution } from '../src/models/institution.model';
import { InstitutionDocumentModel } from '../src/features/institution/i-institution-document.model';
import { FieldOfficerMeta } from '../src/features/admin/a-inspection.models';
import { Notification } from '../src/features/notifications/notification.model';
import { FieldOfficerProfile } from '../src/models/fieldOfficerProfile.model';
import {
  InspectionAssignment,
  InspectionVisit,
  InspectionEvidence,
  InspectionReport,
} from '../src/models/inspection.model';

const app = createApp();

async function request(
  method: string,
  path: string,
  options?: { token?: string; body?: unknown }
) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: {
        ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options?.body ? JSON.stringify(options.body) : undefined,
    });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/pdf')
      ? Buffer.from(await res.arrayBuffer())
      : await res.json();
    return { status: res.status, headers: res.headers, data };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Field Officer API enforces VERIFICATION_OFFICER role', async () => {
  const unauth = await request('GET', '/api/field-officer/dashboard');
  assert.equal(unauth.status, 401);

  const donorId = new Types.ObjectId().toString();
  const originalFindById = User.findById;
  (User as unknown as { findById: unknown }).findById = () => ({
    select: async () => ({ _id: donorId, role: 'DONOR', isActive: true }),
  });

  try {
    const donorToken = signAuthToken(donorId, 'DONOR');
    const forbidden = await request('GET', '/api/field-officer/dashboard', {
      token: donorToken,
    });
    assert.equal(forbidden.status, 403);
  } finally {
    (User as unknown as { findById: unknown }).findById = originalFindById;
  }
});

test('Field Officer ownership check blocks accessing another officer assignment', async () => {
  const officerA = new Types.ObjectId().toString();
  const officerB = new Types.ObjectId().toString();
  const assignmentId = new Types.ObjectId().toString();

  const origUserFind = User.findById;
  const origAssignFind = InspectionAssignment.findById;

  (User as unknown as { findById: unknown }).findById = () => ({
    select: async () => ({
      _id: officerB,
      role: 'VERIFICATION_OFFICER',
      isActive: true,
    }),
  });
  (InspectionAssignment as unknown as { findById: unknown }).findById = async () => ({
    _id: assignmentId,
    officerId: new Types.ObjectId(officerA),
    institutionId: new Types.ObjectId(),
    status: 'SCHEDULED',
  });

  try {
    const tokenB = signAuthToken(officerB, 'VERIFICATION_OFFICER');
    const res = await request('GET', `/api/field-officer/assignments/${assignmentId}`, {
      token: tokenB,
    });
    assert.equal(res.status, 403);
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFind;
    (InspectionAssignment as unknown as { findById: unknown }).findById = origAssignFind;
  }
});

test('Start visit loads dynamic ORPHANAGE vs OLD_AGE_HOME checklist and generates PDF report', async () => {
  const officerId = new Types.ObjectId().toString();
  const instId = new Types.ObjectId().toString();
  const assignmentId = new Types.ObjectId().toString();
  const visitId = new Types.ObjectId().toString();
  const reportId = new Types.ObjectId().toString();

  let savedAssignmentStatus = 'SCHEDULED';
  let createdVisit: Record<string, unknown> | null = null;
  let createdReport: Record<string, unknown> | null = null;

  const origUserFind = User.findById;
  const origAssignFind = InspectionAssignment.findById;
  const origInstFind = Institution.findById;
  const origVisitFindOne = InspectionVisit.findOne;
  const origVisitFindById = InspectionVisit.findById;
  const origVisitCreate = InspectionVisit.create;
  const origEvidenceFind = InspectionEvidence.find;
  const origReportCreate = InspectionReport.create;
  const origReportFindById = InspectionReport.findById;

  (User as unknown as { findById: unknown }).findById = () => ({
    select: () => ({
      lean: async () => ({
        _id: officerId,
        name: 'Officer One',
        email: 'officer@hridaya.org',
        phone: '9876543210',
        role: 'VERIFICATION_OFFICER',
        isActive: true,
      }),
      then: (fn: (v: unknown) => unknown) =>
        Promise.resolve({
          _id: officerId,
          role: 'VERIFICATION_OFFICER',
          isActive: true,
        }).then(fn),
    }),
  });

  const assignmentDoc = {
    _id: new Types.ObjectId(assignmentId),
    institutionId: new Types.ObjectId(instId),
    officerId: new Types.ObjectId(officerId),
    visitNumber: 1,
    visitPurpose: 'INITIAL_VERIFICATION',
    scheduledDate: new Date(),
    scheduledTimeSlot: '10:00 AM - 12:00 PM',
    status: savedAssignmentStatus,
    auditTrail: [] as unknown[],
    startedAt: undefined as Date | undefined,
    completedAt: undefined as Date | undefined,
    save: async () => {
      savedAssignmentStatus = assignmentDoc.status;
    },
  };

  (InspectionAssignment as unknown as { findById: unknown }).findById = async () =>
    assignmentDoc;

  (Institution as unknown as { findById: unknown }).findById = () => ({
    lean: async () => ({
      _id: new Types.ObjectId(instId),
      name: 'Test Old Age Home',
      institutionType: 'OLD_AGE_HOME',
      registrationNumber: 'REG-999',
      description: 'Senior care',
      residentCapacity: 30,
      contactEmail: 'care@oah.org',
      contactPhone: '9123456789',
      address: {
        street: '12 Main Rd',
        city: 'Visakhapatnam',
        state: 'Andhra Pradesh',
        postalCode: '530001',
        country: 'India',
      },
      location: { area: 'MVP' },
      representatives: [],
      documents: [],
      verificationStatus: 'PENDING',
    }),
  });

  (InspectionVisit as unknown as { findOne: unknown }).findOne = async () => null;
  (InspectionVisit as unknown as { create: unknown }).create = async (
    payload: Record<string, unknown>
  ) => {
    createdVisit = {
      _id: new Types.ObjectId(visitId),
      ...payload,
      save: async () => undefined,
    };
    return createdVisit;
  };
  (InspectionVisit as unknown as { findById: unknown }).findById = async () =>
    createdVisit;
  (InspectionEvidence as unknown as { find: unknown }).find = () => ({
    lean: async () => [],
  });
  (InspectionReport as unknown as { create: unknown }).create = async (
    payload: Record<string, unknown>
  ) => {
    createdReport = { _id: new Types.ObjectId(reportId), ...payload };
    return createdReport;
  };
  (InspectionReport as unknown as { findById: unknown }).findById = () => ({
    lean: async () => createdReport,
  });

  try {
    const token = signAuthToken(officerId, 'VERIFICATION_OFFICER');
    const startRes = await request(
      'POST',
      `/api/field-officer/assignments/${assignmentId}/start`,
      { token }
    );
    assert.equal(startRes.status, 200);
    assert.equal(savedAssignmentStatus, 'IN_PROGRESS');
    const responses = (createdVisit as { checklistResponses: Array<{ itemId: string }> })
      .checklistResponses;
    assert.equal(responses.length, 25);
    assert.ok(responses.some((r) => r.itemId === 'oah-12'));
    assert.ok(!responses.some((r) => r.itemId === 'orph-17'));

    // Submitting without required observations fails with 400
    const badSubmit = await request(
      'POST',
      `/api/field-officer/visits/${visitId}/submit`,
      {
        token,
        body: { overallObservations: 'All items checked thoroughly.' },
      }
    );
    assert.equal(badSubmit.status, 400);

    // Fill all required observations with Yes/No and numeric count, then submit
    for (const r of responses as Array<{ itemId: string; observedValue: string; result: string }>) {
      if (r.itemId === 'oah-7') {
        r.observedValue = '28';
        r.result = 'VERIFIED';
      } else {
        r.observedValue = 'Yes';
        r.result = 'VERIFIED';
      }
    }
    const goodSubmit = await request(
      'POST',
      `/api/field-officer/visits/${visitId}/submit`,
      {
        token,
        body: {
          overallObservations:
            'Physical verification completed cleanly across all 25 criteria with accessible ramps, clean kitchen, and verified records.',
        },
      }
    );
    assert.equal(goodSubmit.status, 201);
    assert.equal(savedAssignmentStatus, 'COMPLETED');

    // Generate PDF from backend-confirmed report and verify headers + decompressed content
    const pdfRes = await request(
      'GET',
      `/api/field-officer/reports/${reportId}/pdf`,
      { token }
    );
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    assert.ok(
      (pdfRes.headers.get('content-disposition') || '').includes(
        'HRIDAYA-Inspection-Report-'
      )
    );
    assert.ok((pdfRes.headers.get('cache-control') || '').includes('no-store'));
    assert.ok(Buffer.isBuffer(pdfRes.data));
    const pdfBuf = pdfRes.data as Buffer;
    assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');

    // Inflate PDFKit FlateDecode streams and decode PDF literal/hex text
    const rawLatin1 = pdfBuf.toString('latin1');
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let rawOps = '';
    let match: RegExpExecArray | null;
    while ((match = streamRegex.exec(rawLatin1)) !== null) {
      const streamBytes = Buffer.from(match[1], 'latin1');
      try {
        rawOps += zlib.inflateSync(streamBytes).toString('latin1') + '\n';
      } catch {
        rawOps += match[1] + '\n';
      }
    }
    const decodedHex = rawOps
      .replace(/>\s*-?\d+(?:\.\d+)?\s*</g, '')
      .replace(/<([0-9A-Fa-f]+)>/g, (_m, hex: string) =>
        Buffer.from(hex, 'hex').toString('latin1')
      )
      .replace(/\s+/g, ' ');
    const extractedText = `${rawOps}\n${decodedHex}`;
    assert.ok(extractedText.includes('PHYSICAL INSTITUTION INSPECTION REPORT'));
    assert.ok(extractedText.includes('OLD AGE HOME'));
    assert.ok(extractedText.includes('HRIDAYA'));
    assert.ok(extractedText.includes('FIELD OFFICER DECLARATION'));
    assert.ok(extractedText.includes('Page 1 of'));
    assert.equal(extractedText.includes('PENDING ADMIN REVIEW'), false);
    assert.equal(extractedText.includes('Status:'), false);
    const actualPageCount = (rawLatin1.match(/\/Type\s*\/Page[^s]/g) || []).length;
    assert.ok(actualPageCount >= 1 && actualPageCount <= 3, `Expected compact PDF page count, got ${actualPageCount}`);
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFind;
    (InspectionAssignment as unknown as { findById: unknown }).findById = origAssignFind;
    (Institution as unknown as { findById: unknown }).findById = origInstFind;
    (InspectionVisit as unknown as { findOne: unknown }).findOne = origVisitFindOne;
    (InspectionVisit as unknown as { findById: unknown }).findById = origVisitFindById;
    (InspectionVisit as unknown as { create: unknown }).create = origVisitCreate;
    (InspectionEvidence as unknown as { find: unknown }).find = origEvidenceFind;
    (InspectionReport as unknown as { create: unknown }).create = origReportCreate;
    (InspectionReport as unknown as { findById: unknown }).findById = origReportFindById;
  }
});

test('POST /api/field-officer/assignments/:assignmentId/start handles missing scheduledDate, prevents duplicate visits, and validates errors', async () => {
  const officerId = new Types.ObjectId();
  const otherOfficerId = new Types.ObjectId();
  const assignmentId = new Types.ObjectId();
  const completedAssignmentId = new Types.ObjectId();
  const otherAssignmentId = new Types.ObjectId();
  const institutionId = new Types.ObjectId();
  const visitId = new Types.ObjectId();
  const token = signAuthToken(officerId.toString(), 'VERIFICATION_OFFICER');

  const origUserFind = User.findById;
  const origAssignFind = InspectionAssignment.findById;
  const origInstFind = Institution.findById;
  const origVisitFindOne = InspectionVisit.findOne;
  const origVisitCreate = InspectionVisit.create;

  let visitCreateCount = 0;
  let storedVisit: Record<string, unknown> | null = null;

  // Use a real Mongoose document instance without scheduledDate/scheduledTimeSlot
  const scheduledDoc = new InspectionAssignment({
    _id: assignmentId,
    institutionId,
    officerId,
    visitNumber: 1,
    visitPurpose: 'INITIAL_VERIFICATION',
    status: 'SCHEDULED',
    auditTrail: [],
  });
  let saveCalls = 0;
  scheduledDoc.save = (async function (this: typeof scheduledDoc) {
    await this.validate({ validateModifiedOnly: true });
    saveCalls += 1;
    return this;
  }) as typeof scheduledDoc.save;

  (User as unknown as { findById: unknown }).findById = (id: string) => ({
    select: async () =>
      id === officerId.toString()
        ? { _id: officerId, role: 'VERIFICATION_OFFICER', isActive: true }
        : null,
  });

  (InspectionAssignment as unknown as { findById: unknown }).findById = async (id: string) => {
    if (id === assignmentId.toString()) return scheduledDoc;
    if (id === completedAssignmentId.toString()) {
      return { _id: completedAssignmentId, officerId, institutionId, status: 'COMPLETED' };
    }
    if (id === otherAssignmentId.toString()) {
      return { _id: otherAssignmentId, officerId: otherOfficerId, institutionId, status: 'SCHEDULED' };
    }
    return null;
  };

  (Institution as unknown as { findById: unknown }).findById = () => ({
    lean: async () => ({
      _id: institutionId,
      name: 'Devika Ashramam',
      institutionType: 'ORPHANAGE',
      registrationNumber: '368/2006',
      description: 'Orphanage',
      residentCapacity: 60,
      contactEmail: 'devika@example.org',
      contactPhone: '7816039944',
      address: { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
    }),
  });

  (InspectionVisit as unknown as { findOne: unknown }).findOne = async () => storedVisit;
  (InspectionVisit as unknown as { create: unknown }).create = async (doc: Record<string, unknown>) => {
    visitCreateCount += 1;
    storedVisit = { _id: visitId, ...doc };
    return storedVisit;
  };

  try {
    // 1. Invalid assignment ID -> 400
    const invalidRes = await request('POST', '/api/field-officer/assignments/not-an-id/start', { token });
    assert.equal(invalidRes.status, 400);

    // 2. Non-existent assignment -> 404
    const missingRes = await request(
      'POST',
      `/api/field-officer/assignments/${new Types.ObjectId().toString()}/start`,
      { token }
    );
    assert.equal(missingRes.status, 404);

    // 3. Another officer's assignment -> 403
    const forbiddenRes = await request(
      'POST',
      `/api/field-officer/assignments/${otherAssignmentId.toString()}/start`,
      { token }
    );
    assert.equal(forbiddenRes.status, 403);

    // 4. Completed assignment -> 400
    const completedRes = await request(
      'POST',
      `/api/field-officer/assignments/${completedAssignmentId.toString()}/start`,
      { token }
    );
    assert.equal(completedRes.status, 400);

    // 5. Valid scheduled assignment (even without scheduledDate) -> 200, creates visit, sets IN_PROGRESS
    const startRes = await request(
      'POST',
      `/api/field-officer/assignments/${assignmentId.toString()}/start`,
      { token }
    );
    assert.equal(startRes.status, 200);
    assert.equal(startRes.data.success, true);
    assert.equal(startRes.data.data.assignmentStatus, 'IN_PROGRESS');
    assert.equal(startRes.data.data.visitId, visitId.toString());
    assert.equal(startRes.data.data.institutionType, 'ORPHANAGE');
    assert.ok(startRes.data.data.startedAt);
    assert.equal(visitCreateCount, 1);
    assert.equal(saveCalls, 1);

    // 6. Repeated start request -> 200, returns same visitId, no duplicate visit created
    const retryRes = await request(
      'POST',
      `/api/field-officer/assignments/${assignmentId.toString()}/start`,
      { token }
    );
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.data.data.visitId, visitId.toString());
    assert.equal(visitCreateCount, 1);
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFind;
    (InspectionAssignment as unknown as { findById: unknown }).findById = origAssignFind;
    (Institution as unknown as { findById: unknown }).findById = origInstFind;
    (InspectionVisit as unknown as { findOne: unknown }).findOne = origVisitFindOne;
    (InspectionVisit as unknown as { create: unknown }).create = origVisitCreate;
  }
});

test('GET /api/field-officer/assignments excludes COMPLETED and CANCELLED assignments', async () => {
  const officerId = new Types.ObjectId();
  const token = signAuthToken(officerId.toString(), 'VERIFICATION_OFFICER');
  const instId = new Types.ObjectId();

  const origUserFind = User.findById;
  const origAssignFind = InspectionAssignment.find;
  const origInstFind = Institution.find;
  const origVisitFind = InspectionVisit.find;

  let capturedQuery: Record<string, unknown> | null = null;

  (User as unknown as { findById: unknown }).findById = (id: string) => ({
    select: async () =>
      id === officerId.toString()
        ? { _id: officerId, role: 'VERIFICATION_OFFICER', isActive: true }
        : null,
  });

  (InspectionAssignment as unknown as { find: unknown }).find = (q: Record<string, unknown>) => {
    capturedQuery = q;
    return {
      sort: () => ({
        lean: async () => [
          {
            _id: new Types.ObjectId(),
            institutionId: instId,
            officerId,
            visitNumber: 1,
            visitPurpose: 'INITIAL_VERIFICATION',
            status: 'IN_PROGRESS',
          },
        ],
      }),
    };
  };

  (Institution as unknown as { find: unknown }).find = () => ({
    select: () => ({
      lean: async () => [
        {
          _id: instId,
          name: 'Devika Ashramam',
          institutionType: 'ORPHANAGE',
          verificationStatus: 'PENDING',
          address: { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
        },
      ],
    }),
  });

  (InspectionVisit as unknown as { find: unknown }).find = () => ({
    select: () => ({
      lean: async () => [],
    }),
  });

  try {
    const allRes = await request('GET', '/api/field-officer/assignments?status=ALL', { token });
    assert.equal(allRes.status, 200);
    assert.deepEqual((capturedQuery as unknown as { status?: unknown })?.status, {
      $nin: ['COMPLETED', 'CANCELLED'],
    });
    assert.equal(allRes.data.data.assignments.length, 1);

    const completedRes = await request('GET', '/api/field-officer/assignments?status=COMPLETED', {
      token,
    });
    assert.equal(completedRes.status, 200);
    assert.deepEqual(completedRes.data.data.assignments, []);
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFind;
    (InspectionAssignment as unknown as { findById: unknown }).findById = origAssignFind;
    (Institution as unknown as { findById: unknown }).findById = origInstFind;
    (InspectionVisit as unknown as { find: unknown }).find = origVisitFind;
  }
});

test('PUT /api/field-officer/visits/:visitId/checklist persists answers and blocks submitted visits', async () => {
  const officerId = new Types.ObjectId();
  const visitId = new Types.ObjectId();
  const instId = new Types.ObjectId();
  const token = signAuthToken(officerId.toString(), 'VERIFICATION_OFFICER');

  const origUserFind = User.findById;
  const origVisitFindById = InspectionVisit.findById;
  const origInstFindById = Institution.findById;

  let saveCount = 0;
  const visitDoc = {
    _id: visitId,
    assignmentId: new Types.ObjectId(),
    institutionId: instId,
    officerId,
    institutionType: 'ORPHANAGE',
    status: 'IN_PROGRESS' as 'IN_PROGRESS' | 'SUBMITTED',
    checklistResponses: [] as Array<Record<string, unknown>>,
    overallObservations: '',
    save: async () => {
      saveCount += 1;
    },
  };

  (User as unknown as { findById: unknown }).findById = (id: string) => ({
    select: async () =>
      id === officerId.toString()
        ? { _id: officerId, role: 'VERIFICATION_OFFICER', isActive: true }
        : null,
  });
  (InspectionVisit as unknown as { findById: unknown }).findById = async (id: string) =>
    id === visitId.toString() ? visitDoc : null;
  (Institution as unknown as { findById: unknown }).findById = () => ({
    lean: async () => ({
      _id: instId,
      name: 'Hope Home',
      institutionType: 'ORPHANAGE',
      registrationNumber: 'REG-1',
      description: 'Home',
      residentCapacity: 40,
      contactEmail: 'hope@org.in',
      contactPhone: '9876543210',
      address: { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
      representatives: [],
      documents: [],
      verificationStatus: 'UNDER_REVIEW',
    }),
  });

  try {
    const saveRes = await request(
      'PUT',
      `/api/field-officer/visits/${visitId.toString()}/checklist`,
      {
        token,
        body: {
          checklistResponses: [
            {
              itemId: 'orph-1',
              observedValue: 'Yes',
              result: 'VERIFIED',
              remarks: 'Board visible at gate',
            },
          ],
          overallObservations: 'Step 1 verified cleanly.',
        },
      }
    );
    assert.equal(saveRes.status, 200);
    assert.equal(saveCount, 1);
    const savedFirst = visitDoc.checklistResponses.find((r) => r.itemId === 'orph-1');
    assert.equal(savedFirst?.observedValue, 'Yes');
    assert.equal(savedFirst?.result, 'VERIFIED');
    assert.equal(visitDoc.overallObservations, 'Step 1 verified cleanly.');

    visitDoc.status = 'SUBMITTED';
    const lockedRes = await request(
      'PUT',
      `/api/field-officer/visits/${visitId.toString()}/checklist`,
      {
        token,
        body: { checklistResponses: [] },
      }
    );
    assert.equal(lockedRes.status, 400);
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFind;
    (InspectionVisit as unknown as { findById: unknown }).findById = origVisitFindById;
    (Institution as unknown as { findById: unknown }).findById = origInstFindById;
  }
});

test('Evidence upload, magic-byte validation, private stream, ownership, and delete work end-to-end', async () => {
  const officerId = new Types.ObjectId();
  const otherOfficerId = new Types.ObjectId();
  const visitId = new Types.ObjectId();
  const evidenceId = new Types.ObjectId();
  const token = signAuthToken(officerId.toString(), 'VERIFICATION_OFFICER');
  const otherToken = signAuthToken(otherOfficerId.toString(), 'VERIFICATION_OFFICER');

  const origUserFind = User.findById;
  const origVisitFindById = InspectionVisit.findById;
  const origEvCreate = InspectionEvidence.create;
  const origEvFindOne = InspectionEvidence.findOne;
  const origEvDeleteOne = InspectionEvidence.deleteOne;

  let storedEvidence: Record<string, unknown> | null = null;

  (User as unknown as { findById: unknown }).findById = (id: string) => ({
    select: async () => ({
      _id: new Types.ObjectId(id),
      role: 'VERIFICATION_OFFICER',
      isActive: true,
    }),
  });
  (InspectionVisit as unknown as { findById: unknown }).findById = async () => ({
    _id: visitId,
    assignmentId: new Types.ObjectId(),
    institutionId: new Types.ObjectId(),
    officerId,
    status: 'IN_PROGRESS',
  });
  (InspectionEvidence as unknown as { create: unknown }).create = async (
    doc: Record<string, unknown>
  ) => {
    storedEvidence = { _id: evidenceId, ...doc };
    return storedEvidence;
  };
  (InspectionEvidence as unknown as { findOne: unknown }).findOne = () => ({
    select: async () => storedEvidence,
  });
  (InspectionEvidence as unknown as { deleteOne: unknown }).deleteOne = async () => {
    storedEvidence = null;
    return { deletedCount: 1 };
  };

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  try {
    const badFd = new FormData();
    badFd.append('category', 'EXTERIOR');
    badFd.append('description', 'Spoofed image');
    badFd.append(
      'evidenceFile',
      new Blob([Buffer.from('NOT_A_PNG')], { type: 'image/png' }),
      'bad.png'
    );
    const badRes = await fetch(
      `http://127.0.0.1:${port}/api/field-officer/visits/${visitId.toString()}/evidence`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: badFd }
    );
    assert.equal(badRes.status, 400);

    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const goodFd = new FormData();
    goodFd.append('category', 'EXTERIOR');
    goodFd.append('description', 'Main gate photo');
    goodFd.append(
      'evidenceFile',
      new Blob([pngBytes], { type: 'image/png' }),
      'gate.png'
    );
    const uploadRes = await fetch(
      `http://127.0.0.1:${port}/api/field-officer/visits/${visitId.toString()}/evidence`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: goodFd }
    );
    assert.equal(uploadRes.status, 201);
    const uploadJson = (await uploadRes.json()) as {
      data: { evidence: { id: string; storageKey?: string } };
    };
    assert.equal(uploadJson.data.evidence.id, evidenceId.toString());
    assert.equal(uploadJson.data.evidence.storageKey, undefined);

    const forbiddenStream = await fetch(
      `http://127.0.0.1:${port}/api/field-officer/visits/${visitId.toString()}/evidence/${evidenceId.toString()}/file`,
      { headers: { Authorization: `Bearer ${otherToken}` } }
    );
    assert.equal(forbiddenStream.status, 403);

    const streamRes = await fetch(
      `http://127.0.0.1:${port}/api/field-officer/visits/${visitId.toString()}/evidence/${evidenceId.toString()}/file`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(streamRes.status, 200);
    assert.equal(streamRes.headers.get('content-type'), 'image/png');

    const storageKey = String((storedEvidence as { storageKey?: string } | null)?.storageKey);
    const storedFilePath = path.resolve(env.UPLOAD_DIR, 'inspection-evidence', storageKey);

    const delRes = await fetch(
      `http://127.0.0.1:${port}/api/field-officer/visits/${visitId.toString()}/evidence/${evidenceId.toString()}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(delRes.status, 200);
    assert.equal(storedEvidence, null);
    await assert.rejects(() => fs.stat(storedFilePath));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    (User as unknown as { findById: unknown }).findById = origUserFind;
    (InspectionVisit as unknown as { findById: unknown }).findById = origVisitFindById;
    (InspectionEvidence as unknown as { create: unknown }).create = origEvCreate;
    (InspectionEvidence as unknown as { findOne: unknown }).findOne = origEvFindOne;
    (InspectionEvidence as unknown as { deleteOne: unknown }).deleteOne = origEvDeleteOne;
  }
});

test('GET /api/field-officer/history and /reports/:reportId enforce ownership and filter outcomes', async () => {
  const officerId = new Types.ObjectId();
  const otherOfficerId = new Types.ObjectId();
  const reportId = new Types.ObjectId();
  const token = signAuthToken(officerId.toString(), 'VERIFICATION_OFFICER');
  const otherToken = signAuthToken(otherOfficerId.toString(), 'VERIFICATION_OFFICER');

  const origUserFind = User.findById;
  const origReportFind = InspectionReport.find;
  const origReportFindById = InspectionReport.findById;

  let capturedHistoryQuery: Record<string, unknown> | null = null;
  const reportRecord = {
    _id: reportId,
    reportCode: 'HRD-INSP-20261210-1234',
    visitId: new Types.ObjectId(),
    assignmentId: new Types.ObjectId(),
    institutionId: new Types.ObjectId(),
    officerId,
    visitNumber: 1,
    institutionSnapshot: { name: 'Care Home', institutionType: 'ORPHANAGE' },
    overallOutcome: 'COMPLIANT',
    adminReviewStatus: 'PENDING_ADMIN_REVIEW',
    summaryCounts: { verified: 25, notVerified: 0, needsClarification: 0, notApplicable: 0, total: 25 },
    startedAt: new Date(),
    submittedAt: new Date(),
  };

  (User as unknown as { findById: unknown }).findById = (id: string) => ({
    select: async () => ({
      _id: new Types.ObjectId(id),
      role: 'VERIFICATION_OFFICER',
      isActive: true,
    }),
  });
  (InspectionReport as unknown as { find: unknown }).find = (q: Record<string, unknown>) => {
    capturedHistoryQuery = q;
    return {
      sort: () => ({
        lean: async () => [reportRecord],
      }),
    };
  };
  (InspectionReport as unknown as { findById: unknown }).findById = () => ({
    lean: async () => reportRecord,
  });

  try {
    const histRes = await request('GET', '/api/field-officer/history?outcome=COMPLIANT', {
      token,
    });
    assert.equal(histRes.status, 200);
    assert.equal(capturedHistoryQuery?.overallOutcome, 'COMPLIANT');
    assert.equal(histRes.data.data.reports.length, 1);
    assert.equal(histRes.data.data.reports[0].reportCode, 'HRD-INSP-20261210-1234');

    const detailRes = await request(
      'GET',
      `/api/field-officer/reports/${reportId.toString()}`,
      { token }
    );
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.data.data.report.reportCode, 'HRD-INSP-20261210-1234');

    const forbiddenDetail = await request(
      'GET',
      `/api/field-officer/reports/${reportId.toString()}`,
      { token: otherToken }
    );
    assert.equal(forbiddenDetail.status, 403);
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFind;
    (InspectionReport as unknown as { find: unknown }).find = origReportFind;
    (InspectionReport as unknown as { findById: unknown }).findById = origReportFindById;
  }
});

test('Field Officer PDF pagination produces exact page counts without trailing blank pages across report sizes', async () => {
  const { generateInspectionReportPdf } = await import(
    '../src/services/inspectionPdf.service'
  );
  const buildSampleReport = (count: number, longObs = false, evCount = 0) => ({
    reportCode: 'HRD-INSP-20261211-9001',
    visitId: new Types.ObjectId(),
    assignmentId: new Types.ObjectId(),
    institutionId: new Types.ObjectId(),
    officerId: new Types.ObjectId(),
    visitNumber: 1,
    institutionSnapshot: {
      name: 'Hope Care Home',
      institutionType: 'ORPHANAGE' as const,
      registrationNumber: 'REG-2026-09',
      description: 'Residential care institution',
      residentCapacity: 40,
      contactEmail: 'care@hope.org',
      contactPhone: '9876543210',
      addressText: '12 Anna Salai, Chennai, Tamil Nadu',
      representativeName: 'Lakshmi Menon',
      representativeDesignation: 'Director',
      submittedDocuments: [],
    },
    officerSnapshot: {
      name: 'Ravi Officer',
      email: 'ravi@hridaya.org',
      phone: '9888888888',
    },
    checklistVersion: '2.0',
    commonFindings: [],
    categoryFindings: Array.from({ length: count }, (_, idx) => ({
      itemId: `item-${idx + 1}`,
      sectionKey: 'IDENTITY_REGISTRATION',
      scope: 'INSTITUTION_SPECIFIC' as const,
      label: `Inspection verification check #${idx + 1} with realistic multiline text.`,
      result: 'VERIFIED' as const,
      observedValue: 'Yes',
      remarks: 'Verified physically on premise.',
      evidenceIds: [],
    })),
    summaryCounts: {
      verified: count,
      notVerified: 0,
      needsClarification: 0,
      notApplicable: 0,
      total: count,
    },
    issuesIdentified: [],
    clarificationRequirements: [],
    overallSummary: longObs
      ? 'Detailed physical findings across dormitories, kitchen, fire exits, and records. '.repeat(20)
      : 'Concise physical verification summary.',
    evidenceReferences: Array.from({ length: evCount }, (_, idx) => ({
      evidenceId: `ev-${idx + 1}`,
      category: 'EXTERIOR' as const,
      description: `Exterior photo ${idx + 1}`,
      originalName: `photo-${idx + 1}.jpg`,
      uploadedAt: new Date(),
    })),
    overallOutcome: 'COMPLIANT' as const,
    adminReviewStatus: 'PENDING_ADMIN_REVIEW' as const,
    startedAt: new Date('2026-12-11T09:00:00.000Z'),
    submittedAt: new Date('2026-12-11T10:30:00.000Z'),
  });

  const countPdfPages = (buf: Buffer) =>
    (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;

  const shortPdf = await generateInspectionReportPdf(buildSampleReport(1) as never);
  assert.equal(countPdfPages(shortPdf), 1);

  const twoPagePdf = await generateInspectionReportPdf(buildSampleReport(8) as never);
  assert.equal(countPdfPages(twoPagePdf), 2);

  const longPdf = await generateInspectionReportPdf(
    buildSampleReport(24, true, 4) as never
  );
  const longPages = countPdfPages(longPdf);
  assert.ok(longPages >= 2 && longPages <= 3, `Expected 2-3 pages without blanks, got ${longPages}`);
});

test('Field Officer dashboard & assignments expose institution reschedule requests and document missing status', async () => {
  const officerId = new Types.ObjectId().toString();
  const assignmentId = new Types.ObjectId().toString();
  const institutionId = new Types.ObjectId().toString();
  const missingDocId = new Types.ObjectId().toString();

  const origUserFind = User.findById;
  const origAssignFind = InspectionAssignment.find;
  const origAssignFindById = InspectionAssignment.findById;
  const origReportFind = InspectionReport.find;
  const origReportCount = InspectionReport.countDocuments;
  const origInstFind = Institution.find;
  const origInstFindById = Institution.findById;
  const origVisitFind = InspectionVisit.find;
  const origDocFindOne = InstitutionDocumentModel.findOne;
  const origDocFindById = InstitutionDocumentModel.findById;

  const rescheduleAssignment = {
    _id: new Types.ObjectId(assignmentId),
    institutionId: new Types.ObjectId(institutionId),
    officerId: new Types.ObjectId(officerId),
    visitNumber: 1,
    visitPurpose: 'INITIAL_VERIFICATION',
    scheduledDate: new Date('2026-12-15T10:00:00.000Z'),
    scheduledTimeSlot: '10:00 AM - 12:00 PM',
    status: 'RESCHEDULE_REQUESTED',
    rescheduleRequest: {
      requestedByRole: 'INSTITUTION_REPRESENTATIVE',
      requestedDate: '2026-12-20T00:00:00.000Z',
      requestedTime: '2:00 PM - 4:00 PM',
      reason: 'Trust board inspection conflict on original date.',
      requestedAt: new Date('2026-12-11T08:00:00.000Z'),
      status: 'PENDING',
    },
  };

  (User as unknown as { findById: unknown }).findById = (id: string) => {
    const officerRecord = {
      _id: new Types.ObjectId(id),
      id,
      name: 'Officer One',
      email: 'o1@hridaya.org',
      phone: '9876543210',
      role: 'VERIFICATION_OFFICER',
      isActive: true,
    };
    return {
      select: () => ({
        lean: async () => officerRecord,
        then: (cb: (v: unknown) => unknown, errCb?: (e: unknown) => unknown) =>
          Promise.resolve(officerRecord).then(cb, errCb),
      }),
      then: (cb: (v: unknown) => unknown, errCb?: (e: unknown) => unknown) =>
        Promise.resolve(officerRecord).then(cb, errCb),
    };
  };
  (InspectionAssignment as unknown as { find: unknown }).find = () => ({
    sort: () => ({ lean: async () => [rescheduleAssignment] }),
  });
  (InspectionAssignment as unknown as { findById: unknown }).findById = async () =>
    rescheduleAssignment;
  (InspectionReport as unknown as { find: unknown }).find = () => ({
    sort: () => ({ limit: () => ({ lean: async () => [] }) }),
  });
  (InspectionReport as unknown as { countDocuments: unknown }).countDocuments = async () => 0;
  (InspectionVisit as unknown as { find: unknown }).find = () => ({
    select: () => ({ lean: async () => [] }),
  });
  (InstitutionDocumentModel as unknown as { findOne: unknown }).findOne = () => ({
    select: () => ({ lean: async () => null }),
  });
  (InstitutionDocumentModel as unknown as { findById: unknown }).findById = () => ({
    select: () => ({ lean: async () => null }),
  });
  (Institution as unknown as { find: unknown }).find = () => ({
    select: () => ({
      lean: async () => [
        {
          _id: new Types.ObjectId(institutionId),
          name: 'Reschedule Care Home',
          institutionType: 'ORPHANAGE',
          address: { city: 'Chennai', state: 'Tamil Nadu' },
          verificationStatus: 'UNDER_REVIEW',
        },
      ],
    }),
  });
  (Institution as unknown as { findById: unknown }).findById = () => ({
    select: () => ({
      lean: async () => ({
        _id: new Types.ObjectId(institutionId),
        name: 'Reschedule Care Home',
        institutionType: 'ORPHANAGE',
        documents: [
          {
            documentId: new Types.ObjectId(missingDocId),
            category: 'REGISTRATION_CERTIFICATE',
            originalFileName: 'missing.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 1024,
            storageKey: 'nonexistent-binary-file.pdf',
          },
        ],
      }),
    }),
    lean: async () => ({
      _id: new Types.ObjectId(institutionId),
      name: 'Reschedule Care Home',
      institutionType: 'ORPHANAGE',
      documents: [],
      address: { city: 'Chennai', state: 'Tamil Nadu' },
      verificationStatus: 'UNDER_REVIEW',
    }),
  });

  try {
    const token = signAuthToken(officerId, 'VERIFICATION_OFFICER');
    const dashRes = await request('GET', '/api/field-officer/dashboard', { token });
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.data.data.pendingRescheduleRequests.length, 1);
    assert.equal(
      dashRes.data.data.pendingRescheduleRequests[0].rescheduleRequest.requestedTime,
      '2:00 PM - 4:00 PM'
    );

    const listRes = await request('GET', '/api/field-officer/assignments', { token });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.data.assignments[0].rescheduleRequest.status, 'PENDING');
    assert.equal(
      listRes.data.data.assignments[0].rescheduleRequest.requestedByRole,
      'INSTITUTION_REPRESENTATIVE'
    );

    // Missing document binary returns 404 DOCUMENT_FILE_MISSING
    const docRes = await request(
      'GET',
      `/api/field-officer/assignments/${assignmentId}/documents/${missingDocId}`,
      { token }
    );
    assert.equal(docRes.status, 404);
    assert.equal(docRes.data.code, 'DOCUMENT_FILE_MISSING');
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFind;
    (InspectionAssignment as unknown as { find: unknown }).find = origAssignFind;
    (InspectionAssignment as unknown as { findById: unknown }).findById = origAssignFindById;
    (InspectionReport as unknown as { find: unknown }).find = origReportFind;
    (InspectionReport as unknown as { countDocuments: unknown }).countDocuments = origReportCount;
    (Institution as unknown as { find: unknown }).find = origInstFind;
    (Institution as unknown as { findById: unknown }).findById = origInstFindById;
    (InspectionVisit as unknown as { find: unknown }).find = origVisitFind;
    (InstitutionDocumentModel as unknown as { findOne: unknown }).findOne = origDocFindOne;
    (InstitutionDocumentModel as unknown as { findById: unknown }).findById = origDocFindById;
  }
});

test('GET and PATCH /api/field-officer/profile return and update officer profile and stats', async () => {
  const officerId = new Types.ObjectId().toString();
  const profileId = new Types.ObjectId();

  let currentName = 'Ananya Sharma';
  let currentPhone = '9876543210';
  let currentCity = 'Visakhapatnam';

  const origUserFindById = User.findById;
  const origUserFindByIdAndUpdate = User.findByIdAndUpdate;
  const origProfileFindOne = FieldOfficerProfile.findOne;
  const origProfileFindOneAndUpdate = FieldOfficerProfile.findOneAndUpdate;
  const origMetaFindOne = FieldOfficerMeta.findOne;
  const origAssignFind = InspectionAssignment.find;
  const origReportFind = InspectionReport.find;

  (User as unknown as { findById: unknown }).findById = () => ({
    select: () => ({
      lean: async () => ({
        _id: new Types.ObjectId(officerId),
        name: currentName,
        email: 'ananya.fo@hridaya.org',
        phone: currentPhone,
        role: 'VERIFICATION_OFFICER',
        isActive: true,
        createdAt: new Date('2026-01-10T08:00:00Z'),
      }),
      then: (fn: (v: unknown) => unknown) =>
        Promise.resolve({
          _id: new Types.ObjectId(officerId),
          name: currentName,
          email: 'ananya.fo@hridaya.org',
          phone: currentPhone,
          role: 'VERIFICATION_OFFICER',
          isActive: true,
        }).then(fn),
    }),
  });

  (User as unknown as { findByIdAndUpdate: unknown }).findByIdAndUpdate = async (
    _id: unknown,
    update: { $set?: { name?: string; phone?: string } }
  ) => {
    if (update.$set?.name) currentName = update.$set.name;
    if (update.$set?.phone) currentPhone = update.$set.phone;
    return {
      _id: new Types.ObjectId(officerId),
      name: currentName,
      phone: currentPhone,
    };
  };

  (FieldOfficerProfile as unknown as { findOne: unknown }).findOne = () => ({
    select: () => ({
      lean: async () => ({
        _id: profileId,
        userId: new Types.ObjectId(officerId),
        fullName: currentName,
        dateOfBirth: new Date('1994-03-20T00:00:00Z'),
        phone: currentPhone,
        address: {
          houseAndStreet: '45 Beach Road',
          city: currentCity,
          district: 'Visakhapatnam',
          state: 'Andhra Pradesh',
          pinCode: '530001',
        },
        qualification: {
          highestQualification: 'MSW',
          institutionName: 'Andhra University',
          passingYear: 2018,
        },
        experience: {
          experienceType: 'EXPERIENCED',
          totalYears: 4,
          previousOrganisation: 'Care Trust',
          relevantExperienceSummary: 'Social audit and shelter inspections',
        },
        qualificationCertificateDocument: {
          documentId: 'fodoc_qual_1',
          originalName: 'msw-degree.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 24500,
        },
        createdAt: new Date('2026-01-10T08:00:00Z'),
      }),
    }),
  });

  (FieldOfficerProfile as unknown as { findOneAndUpdate: unknown }).findOneAndUpdate = async (
    _filter: unknown,
    update: { $set?: Record<string, string> }
  ) => {
    if (update.$set?.['address.city']) {
      currentCity = update.$set['address.city'];
    }
    return null;
  };

  (FieldOfficerMeta as unknown as { findOne: unknown }).findOne = () => ({
    lean: async () => ({
      userId: new Types.ObjectId(officerId),
      assignedRegion: 'Coastal Andhra',
    }),
  });

  (InspectionAssignment as unknown as { find: unknown }).find = () => ({
    select: () => ({
      lean: async () => [
        { status: 'SCHEDULED' },
        { status: 'IN_PROGRESS' },
        { status: 'COMPLETED' },
      ],
    }),
  });

  (InspectionReport as unknown as { find: unknown }).find = () => ({
    select: () => ({
      lean: async () => [
        { overallOutcome: 'COMPLIANT' },
        { overallOutcome: 'ISSUES_FOUND' },
      ],
    }),
  });

  try {
    const token = signAuthToken(officerId, 'VERIFICATION_OFFICER');
    const getRes = await request('GET', '/api/field-officer/profile', { token });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.data.data.user.name, 'Ananya Sharma');
    assert.equal(getRes.data.data.assignedRegion, 'Coastal Andhra');
    assert.equal(getRes.data.data.stats.assigned, 3);
    assert.equal(getRes.data.data.stats.completedReports, 2);
    assert.equal(getRes.data.data.stats.compliantReports, 1);

    const patchRes = await request('PATCH', '/api/field-officer/profile', {
      token,
      body: {
        name: 'Ananya R. Sharma',
        phone: '9988776655',
        address: { city: 'Vijayawada' },
      },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.data.user.name, 'Ananya R. Sharma');
    assert.equal(patchRes.data.data.user.phone, '9988776655');
    assert.equal(patchRes.data.data.profile.address.city, 'Vijayawada');
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFindById;
    (User as unknown as { findByIdAndUpdate: unknown }).findByIdAndUpdate = origUserFindByIdAndUpdate;
    (FieldOfficerProfile as unknown as { findOne: unknown }).findOne = origProfileFindOne;
    (FieldOfficerProfile as unknown as { findOneAndUpdate: unknown }).findOneAndUpdate = origProfileFindOneAndUpdate;
    (FieldOfficerMeta as unknown as { findOne: unknown }).findOne = origMetaFindOne;
    (InspectionAssignment as unknown as { find: unknown }).find = origAssignFind;
    (InspectionReport as unknown as { find: unknown }).find = origReportFind;
  }
});

test('GET /api/notifications returns field officer inspection notifications with cursor and serverTime', async () => {
  const officerId = new Types.ObjectId();
  const notifId = new Types.ObjectId();
  const assignmentId = new Types.ObjectId();

  const origUserFindById = User.findById;
  const origNotifFind = Notification.find;
  const origNotifCount = Notification.countDocuments;

  (User as unknown as { findById: unknown }).findById = () => ({
    select: async () => ({
      _id: officerId,
      role: 'VERIFICATION_OFFICER',
      isActive: true,
    }),
  });

  (Notification as unknown as { find: unknown }).find = () => ({
    sort: () => ({
      limit: async () => [
        {
          _id: notifId,
          recipientUserId: officerId,
          eventType: 'INSPECTION_ASSIGNED',
          toastType: 'INFO',
          title: 'New Inspection Assigned',
          message: 'You have been assigned to inspect Sunshine Care Home.',
          relatedRequestId: null,
          relatedItemId: null,
          relatedContributionId: null,
          relatedOfferId: null,
          relatedAssignmentId: assignmentId,
          relatedInstitutionId: null,
          destinationPath: `/assignments/${assignmentId.toString()}`,
          isRead: false,
          readAt: null,
          createdAt: new Date('2026-12-12T04:00:00.000Z'),
        },
      ],
    }),
  });
  (Notification as unknown as { countDocuments: unknown }).countDocuments = async () => 1;

  try {
    const token = signAuthToken(officerId.toString(), 'VERIFICATION_OFFICER');
    const res = await request('GET', '/api/notifications', { token });
    assert.equal(res.status, 200);
    assert.equal(res.data.data.unreadCount, 1);
    assert.equal(res.data.data.notifications.length, 1);
    assert.equal(res.data.data.notifications[0].eventType, 'INSPECTION_ASSIGNED');
    assert.equal(
      res.data.data.notifications[0].destinationPath,
      `/assignments/${assignmentId.toString()}`
    );
    assert.ok(res.data.data.cursor);
    assert.ok(res.data.data.serverTime);
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFindById;
    (Notification as unknown as { find: unknown }).find = origNotifFind;
    (Notification as unknown as { countDocuments: unknown }).countDocuments = origNotifCount;
  }
});
