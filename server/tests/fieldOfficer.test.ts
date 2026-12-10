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
