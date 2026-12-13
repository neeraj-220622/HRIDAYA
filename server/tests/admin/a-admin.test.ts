import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { Donation } from '../../src/models/donation.model';
import { Institution } from '../../src/models/institution.model';
import { Restaurant } from '../../src/models/restaurant.model';
import { User, UserRole } from '../../src/models/user.model';
import { InstitutionDocumentModel } from '../../src/features/institution/i-institution-document.model';
import { NeedModel } from '../../src/features/institution/i-need.model';
import { FoodOffer } from '../../src/features/restaurant/r-food-offer.model';
import {
  AdminAuditLog,
  FieldOfficerMeta,
  InspectionAssignment,
  InspectionEvidence,
  InspectionReport,
  InspectionVisit,
} from '../../src/features/admin/a-inspection.models';
import { PlatformComplaint } from '../../src/features/admin/a-operations.models';

dotenv.config();

process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';

let server: http.Server;
let baseUrl: string;
let jwtSecret: string;
let tempStorageDir: string;

function makeToken(userId: Types.ObjectId, role: UserRole): string {
  return jwt.sign({ role }, jwtSecret, {
    subject: userId.toString(),
    expiresIn: '1d',
  });
}

function mockQueryResult<T>(value: T) {
  const chain = {
    select: () => chain,
    sort: () => chain,
    limit: () => chain,
    lean: async () => value,
    then: (onFulfilled?: (v: T) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve(value).then(onFulfilled, onRejected),
  };
  return chain;
}

function mockAuthUserLookup(
  userId: Types.ObjectId,
  role: UserRole,
  options: { isActive?: boolean; name?: string } = {}
) {
  const { isActive = true, name = 'Admin User' } = options;
  return mock.method(User, 'findById', (id: unknown) => {
    const idStr =
      typeof id === 'string'
        ? id
        : id && typeof (id as { toString?: () => string }).toString === 'function'
          ? (id as { toString: () => string }).toString()
          : '';
    if (idStr !== userId.toString()) {
      return mockQueryResult(null);
    }
    return mockQueryResult({
      _id: userId,
      id: userId.toString(),
      name,
      role,
      isActive,
    });
  });
}

async function requestJson<T = unknown>(
  reqPath: string,
  options: RequestInit = {}
): Promise<{
  status: number;
  body: { success: boolean; code?: string; message: string; data?: T };
}> {
  const response = await fetch(`${baseUrl}${reqPath}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const body = (await response.json()) as {
    success: boolean;
    code?: string;
    message: string;
    data?: T;
  };
  return { status: response.status, body };
}

before(async () => {
  tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hridaya-admin-docs-'));
  process.env.PRIVATE_STORAGE_DIR = tempStorageDir;

  const { env } = await import('../../src/config/env');
  const { createApp } = await import('../../src/app');

  jwtSecret = env.JWT_SECRET;
  const app = createApp();
  server = await new Promise<http.Server>((resolve) => {
    const srv = app.listen(0, () => resolve(srv));
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterEach(() => {
  mock.restoreAll();
});

after(async () => {
  fs.rmSync(tempStorageDir, { recursive: true, force: true });
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

describe('Admin Portal Backend APIs & RBAC', () => {
  test('rejects unauthenticated and non-ADMIN roles with 401/403 across admin endpoints', async () => {
    const noAuth = await requestJson('/api/admin/overview');
    assert.equal(noAuth.status, 401);

    const nonAdminRoles: UserRole[] = [
      'DONOR',
      'VERIFICATION_OFFICER',
      'INSTITUTION_REPRESENTATIVE',
      'RESTAURANT_REPRESENTATIVE',
    ];

    for (const role of nonAdminRoles) {
      const uid = new Types.ObjectId();
      mockAuthUserLookup(uid, role, { name: `User ${role}` });
      const res = await requestJson('/api/admin/overview', {
        headers: { Authorization: `Bearer ${makeToken(uid, role)}` },
      });
      assert.equal(res.status, 403, `Expected 403 for role ${role}`);
      mock.restoreAll();
    }

    const inactiveAdminId = new Types.ObjectId();
    mockAuthUserLookup(inactiveAdminId, 'ADMIN', { isActive: false });
    const inactiveRes = await requestJson('/api/admin/overview', {
      headers: { Authorization: `Bearer ${makeToken(inactiveAdminId, 'ADMIN')}` },
    });
    assert.equal(inactiveRes.status, 401);
  });

  test('GET /api/admin/overview aggregates live counts and recent activities', async () => {
    const adminId = new Types.ObjectId();
    mockAuthUserLookup(adminId, 'ADMIN', { name: 'Chief Admin' });

    mock.method(User, 'countDocuments', async (q?: Record<string, unknown>) =>
      q && 'role' in q ? 3 : 12
    );
    mock.method(Institution, 'countDocuments', async (q?: Record<string, unknown>) =>
      q && q.verificationStatus === 'APPROVED' ? 4 : 2
    );
    mock.method(Restaurant, 'countDocuments', async () => 5);
    mock.method(InspectionAssignment, 'countDocuments', async () => 1);
    mock.method(NeedModel, 'countDocuments', async () => 7);
    mock.method(Donation, 'countDocuments', async () => 19);
    mock.method(FoodOffer, 'countDocuments', async () => 3);
    mock.method(AdminAuditLog, 'find', () =>
      mockQueryResult([
        {
          _id: new Types.ObjectId(),
          targetType: 'INSTITUTION',
          action: 'Approved Institution Application',
          actorName: 'Chief Admin',
          remarks: 'Verified report',
          createdAt: new Date(),
        },
      ])
    );
    mock.method(Institution, 'find', () => mockQueryResult([]));
    mock.method(Restaurant, 'find', () => mockQueryResult([]));

    const res = await requestJson<{
      registeredUsers: number;
      verifiedInstitutions: number;
      pendingInstitutionVerifications: number;
      pendingRestaurantVerifications: number;
      activeFieldOfficers: number;
      pendingInspections: number;
      publishedNeeds: number;
      totalDonations: number;
      activeFoodOffers: number;
      recentActivities: Array<{ title: string }>;
    }>('/api/admin/overview', {
      headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data?.registeredUsers, 12);
    assert.equal(res.body.data?.verifiedInstitutions, 4);
    assert.equal(res.body.data?.pendingRestaurantVerifications, 5);
    assert.equal(res.body.data?.publishedNeeds, 7);
    assert.equal(res.body.data?.totalDonations, 19);
    assert.equal(res.body.data?.recentActivities.length, 1);
  });

  test('Institution inspection report & workflow: assign officer, fetch report, decide, and stream private document', async () => {
    const adminId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const officerId = new Types.ObjectId();
    const docId = new Types.ObjectId();

    const samplePdfPath = path.join(tempStorageDir, 'reg-cert.pdf');
    fs.writeFileSync(samplePdfPath, '%PDF-1.4\n%sample private cert\n');

    mock.method(User, 'findById', (id: unknown) => {
      const idStr = String(id);
      if (idStr === adminId.toString()) {
        return mockQueryResult({
          _id: adminId,
          id: idStr,
          name: 'Chief Admin',
          role: 'ADMIN',
          isActive: true,
        });
      }
      if (idStr === officerId.toString()) {
        return mockQueryResult({ _id: officerId, name: 'Ravi Teja' });
      }
      return mockQueryResult(null);
    });

    // 1. Fetch generated inspection report matching inspectionreports schema
    mock.method(Institution, 'exists', async () => ({ _id: instId }));
    mock.method(InspectionReport, 'findOne', () =>
      mockQueryResult({
        _id: new Types.ObjectId(),
        reportCode: 'HRD-INSP-20261210-A9BD',
        institutionId: instId,
        officerId,
        visitNumber: 1,
        checklistVersion: '2.0.0',
        officerSnapshot: {
          name: 'Victor Von Doom',
          email: 'victor@hridaya.org',
          phone: '9876501234',
        },
        institutionSnapshot: {
          name: 'Devika Ashramam',
          institutionType: 'ORPHANAGE',
          residentCapacity: 60,
        },
        categoryFindings: [
          {
            itemId: 'orph-1',
            sectionKey: 'IDENTITY_REGISTRATION',
            label: 'Does the institution exist at the registered address?',
            observedValue: 'Yes',
            result: 'VERIFIED',
          },
        ],
        summaryCounts: {
          verified: 25,
          notVerified: 0,
          needsClarification: 0,
          notApplicable: 0,
          total: 25,
        },
        overallSummary: 'All compliance checks verified on site.',
        overallOutcome: 'COMPLIANT',
        adminReviewStatus: 'PENDING_ADMIN_REVIEW',
        startedAt: new Date('2026-12-10T08:46:33Z'),
        submittedAt: new Date('2026-12-10T08:50:26Z'),
        createdAt: new Date(),
      })
    );

    const reportRes = await requestJson<{
      report: {
        reportCode: string;
        officerName: string;
        overallOutcome: string;
        summaryCounts: { verified: number; total: number };
        checklistFindings: Array<{ itemId: string; sectionKey: string }>;
      };
    }>(`/api/admin/institutions/${instId.toString()}/inspection-report`, {
      headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
    });
    assert.equal(reportRes.status, 200);
    assert.equal(reportRes.body.data?.report.reportCode, 'HRD-INSP-20261210-A9BD');
    assert.equal(reportRes.body.data?.report.officerName, 'Victor Von Doom');
    assert.equal(reportRes.body.data?.report.overallOutcome, 'COMPLIANT');
    assert.equal(reportRes.body.data?.report.summaryCounts.verified, 25);
    assert.equal(reportRes.body.data?.report.checklistFindings.length, 1);

    // 2. Private document stream enforces ADMIN and serves file from local private storage
    mock.method(Institution, 'findById', () =>
      mockQueryResult({
        _id: instId,
        name: 'Devika Ashramam',
        institutionType: 'ORPHANAGE',
        description: 'Care home',
        contactEmail: 'care@example.org',
        contactPhone: '9876543210',
        address: {
          street: '10 Main St',
          city: 'Visakhapatnam',
          state: 'Andhra Pradesh',
          postalCode: '521173',
          country: 'India',
        },
        verificationStatus: 'PENDING',
        isActive: true,
        documents: [{ documentId: docId.toString() }],
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    );
    let instDocSelectArg: unknown;
    mock.method(InstitutionDocumentModel, 'findOne', () => {
      const chain = mockQueryResult({
        _id: docId,
        institutionId: instId,
        originalFileName: 'reg-cert.pdf',
        storageKey: 'reg-cert.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 32,
      });
      const origSelect = chain.select;
      chain.select = (fields?: unknown) => {
        instDocSelectArg = fields;
        return origSelect();
      };
      return chain;
    });

    const fileRes = await fetch(
      `${baseUrl}/api/admin/institutions/${instId.toString()}/documents/${docId.toString()}`,
      { headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` } }
    );
    assert.equal(fileRes.status, 200);
    assert.equal(instDocSelectArg, '+storageKey +gridFsFileId');
    assert.equal(fileRes.headers.get('content-type'), 'application/pdf');
    assert.equal(fileRes.headers.get('cache-control'), 'private, no-store');

    // 3. Decision validation rejects short remarks and records valid APPROVED decision
    const badDecision = await requestJson(
      `/api/admin/institutions/${instId.toString()}/decision`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
        body: JSON.stringify({ decision: 'APPROVED', remarks: '' }),
      }
    );
    assert.equal(badDecision.status, 400);

    const savedInstDoc = {
      _id: instId,
      name: 'Devika Ashramam',
      institutionType: 'ORPHANAGE',
      description: 'Care home',
      contactEmail: 'care@example.org',
      contactPhone: '9876543210',
      address: {
        street: '10 Main St',
        city: 'Visakhapatnam',
        state: 'Andhra Pradesh',
        postalCode: '521173',
        country: 'India',
      },
      verificationStatus: 'UNDER_REVIEW',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async function () {
        return this;
      },
    };
    let findByIdCalls = 0;
    mock.method(Institution, 'findById', () => {
      findByIdCalls += 1;
      return findByIdCalls === 1
        ? Promise.resolve(savedInstDoc)
        : mockQueryResult(savedInstDoc);
    });
    mock.method(AdminAuditLog, 'create', async (doc: unknown) => ({
      _id: new Types.ObjectId(),
      ...(doc as object),
      createdAt: new Date(),
    }));
    mock.method(User, 'find', () => mockQueryResult([]));
    mock.method(InstitutionDocumentModel, 'find', () => mockQueryResult([]));
    mock.method(InspectionAssignment, 'find', () => mockQueryResult([]));
    mock.method(InspectionReport, 'find', () => mockQueryResult([]));
    mock.method(InspectionReport, 'updateMany', async () => ({ modifiedCount: 1 }));
    mock.method(AdminAuditLog, 'find', () => mockQueryResult([]));

    const approveRes = await requestJson<{
      institution: { verificationStatus: string };
    }>(`/api/admin/institutions/${instId.toString()}/decision`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
      body: JSON.stringify({
        decision: 'APPROVED',
        remarks: 'Inspection report verified against trust deed.',
      }),
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data?.institution.verificationStatus, 'APPROVED');
  });

  test('Restaurant verification lists SUBMITTED apps cleanly and updates status via document-only review', async () => {
    const adminId = new Types.ObjectId();
    const restId = new Types.ObjectId();
    mockAuthUserLookup(adminId, 'ADMIN', { name: 'Chief Admin' });

    const restRecord = {
      _id: restId,
      userId: new Types.ObjectId(),
      restaurantName: 'Celebrations',
      businessType: 'Restaurant',
      ownerName: 'Eren Yeager',
      mobileNumber: '9876543210',
      city: 'Pendurthi',
      state: 'Andhra Pradesh',
      fssaiNumber: '20126001000123',
      applicationStatus: 'SUBMITTED',
      submittedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      privateDocuments: {
        fssaiCertificate: {
          documentId: 'doc_123',
          storageKey: 'restaurants/fssai.pdf',
          originalName: 'fssai.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 21000,
        },
      },
      save: async function () {
        return this;
      },
      toObject: function () {
        return this;
      },
    };

    mock.method(Restaurant, 'find', () => mockQueryResult([restRecord]));
    mock.method(AdminAuditLog, 'find', () => mockQueryResult([]));

    const listRes = await requestJson<{
      restaurants: Array<{
        restaurantName: string;
        applicationStatus: string;
        privateDocuments: Array<{ secureEndpoint: string }>;
      }>;
    }>('/api/admin/restaurants', {
      headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data?.restaurants[0].restaurantName, 'Celebrations');
    assert.equal(listRes.body.data?.restaurants[0].applicationStatus, 'SUBMITTED');
    assert.ok(
      listRes.body.data?.restaurants[0].privateDocuments[0].secureEndpoint.includes(
        `/api/admin/restaurants/${restId.toString()}/documents/doc_123`
      )
    );

    const restPdfDir = path.join(tempStorageDir, 'restaurants');
    fs.mkdirSync(restPdfDir, { recursive: true });
    fs.writeFileSync(path.join(restPdfDir, 'fssai.pdf'), '%PDF-1.4\n%fssai\n');

    let restSelectArg: unknown;
    mock.method(Restaurant, 'findById', () => {
      const chain = mockQueryResult(restRecord);
      const origSelect = chain.select;
      chain.select = (fields?: unknown) => {
        restSelectArg = fields;
        return origSelect();
      };
      return chain;
    });

    const restDocRes = await fetch(
      `${baseUrl}/api/admin/restaurants/${restId.toString()}/documents/doc_123`,
      { headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` } }
    );
    assert.equal(restDocRes.status, 200);
    assert.equal(restSelectArg, '+privateDocuments');
    assert.equal(restDocRes.headers.get('content-type'), 'application/pdf');
    assert.equal(restDocRes.headers.get('cache-control'), 'private, no-store');

    mock.method(Restaurant, 'findById', () => mockQueryResult(restRecord));
    mock.method(AdminAuditLog, 'create', async (doc: unknown) => ({
      _id: new Types.ObjectId(),
      ...(doc as object),
      createdAt: new Date(),
    }));

    const decideRes = await requestJson<{
      restaurant: { applicationStatus: string };
    }>(`/api/admin/restaurants/${restId.toString()}/decision`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
      body: JSON.stringify({
        decision: 'APPROVED',
        remarks: 'FSSAI certificate and owner ID verified.',
      }),
    });
    assert.equal(decideRes.status, 200);
    assert.equal(decideRes.body.data?.restaurant.applicationStatus, 'APPROVED');
  });

  test('Field Officer creation, inspection reassignment guard, and User self-deactivation protection', async () => {
    const adminId = new Types.ObjectId();
    const donorId = new Types.ObjectId();
    const officerId = new Types.ObjectId();
    const inspectionId = new Types.ObjectId();

    mockAuthUserLookup(adminId, 'ADMIN', { name: 'Chief Admin' });

    // Create field officer
    mock.method(User, 'findOne', () => mockQueryResult(null));
    mock.method(User, 'create', async (payload: Record<string, unknown>) => ({
      _id: officerId,
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      role: payload.role,
      isActive: true,
      createdAt: new Date(),
    }));
    mock.method(FieldOfficerMeta, 'create', async () => ({
      _id: new Types.ObjectId(),
      userId: officerId,
      assignedRegion: 'Visakhapatnam',
    }));
    mock.method(AdminAuditLog, 'create', async () => ({
      _id: new Types.ObjectId(),
    }));

    const createOffRes = await requestJson<{
      officer: { role?: string; assignedRegion: string; email: string };
    }>('/api/admin/field-officers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
      body: JSON.stringify({
        name: 'Ravi Teja',
        email: 'ravi.officer@hridaya.org',
        phone: '9876543210',
        password: 'StrongPassword123',
        assignedRegion: 'Visakhapatnam',
      }),
    });
    assert.equal(createOffRes.status, 201);
    assert.equal(createOffRes.body.data?.officer.assignedRegion, 'Visakhapatnam');

    // Cannot reassign COMPLETED inspection
    mock.method(InspectionAssignment, 'findById', async () => ({
      _id: inspectionId,
      status: 'COMPLETED',
    }));
    const reassignRes = await requestJson(
      `/api/admin/inspections/${inspectionId.toString()}/reassign`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
        body: JSON.stringify({
          officerId: officerId.toString(),
          scheduledAt: '2026-12-15',
        }),
      }
    );
    assert.equal(reassignRes.status, 400);

    // Admin cannot deactivate own account
    const selfDeactivate = await requestJson(
      `/api/admin/users/${adminId.toString()}/status`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
        body: JSON.stringify({ isActive: false }),
      }
    );
    assert.equal(selfDeactivate.status, 400);

    // Deactivating donor succeeds
    mock.method(User, 'findById', (id: unknown) => {
      const idStr = String(id);
      if (idStr === adminId.toString()) {
        return mockQueryResult({
          _id: adminId,
          id: idStr,
          name: 'Chief Admin',
          role: 'ADMIN',
          isActive: true,
        });
      }
      return mockQueryResult({
        _id: donorId,
        name: 'Donor One',
        email: 'donor@example.com',
        phone: '9876543210',
        role: 'DONOR',
        isActive: true,
        createdAt: new Date(),
        save: async function () {
          return this;
        },
      });
    });

    const toggleRes = await requestJson<{ user: { isActive: boolean } }>(
      `/api/admin/users/${donorId.toString()}/status`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
        body: JSON.stringify({ isActive: false }),
      }
    );
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.body.data?.user.isActive, false);
  });

  test('Operational monitoring & analytics reports return live database datasets', async () => {
    const adminId = new Types.ObjectId();
    mockAuthUserLookup(adminId, 'ADMIN');

    mock.method(NeedModel, 'find', () => mockQueryResult([]));
    mock.method(Donation, 'find', () => mockQueryResult([]));
    mock.method(FoodOffer, 'find', () => mockQueryResult([]));
    mock.method(PlatformComplaint, 'find', () => mockQueryResult([]));
    mock.method(Institution, 'find', () => mockQueryResult([]));
    mock.method(Restaurant, 'find', () => mockQueryResult([]));
    mock.method(User, 'find', () => mockQueryResult([]));
    mock.method(InspectionAssignment, 'find', () => mockQueryResult([]));

    for (const ep of [
      '/api/admin/needs',
      '/api/admin/donations',
      '/api/admin/food-offers',
      '/api/admin/complaints',
      '/api/admin/reports',
    ]) {
      const res = await requestJson(ep, {
        headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
      });
      assert.equal(res.status, 200, `Expected 200 for ${ep}`);
    }
  });

  test('Admin-to-Field-Officer connectivity: assignment, officer retrieval, evidence stream, PDF download, and role guard', async () => {
    const adminId = new Types.ObjectId();
    const officerId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const assignmentId = new Types.ObjectId();
    const evidenceId = new Types.ObjectId();

    mock.method(User, 'findById', (id: unknown) => {
      const idStr = String(id);
      if (idStr === adminId.toString()) {
        return mockQueryResult({
          _id: adminId,
          id: idStr,
          name: 'Chief Admin',
          role: 'ADMIN',
          isActive: true,
        });
      }
      if (idStr === officerId.toString()) {
        return mockQueryResult({
          _id: officerId,
          id: idStr,
          name: 'Officer Two',
          role: 'VERIFICATION_OFFICER',
          isActive: true,
        });
      }
      return mockQueryResult(null);
    });

    const instRecord = {
      _id: instId,
      name: 'Hope Orphanage',
      institutionType: 'ORPHANAGE',
      description: 'Child care home',
      contactEmail: 'hope@example.org',
      contactPhone: '9876543210',
      address: {
        street: '10 Beach Rd',
        city: 'Visakhapatnam',
        state: 'Andhra Pradesh',
        postalCode: '530001',
        country: 'India',
      },
      verificationStatus: 'PENDING',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async function () {
        return this;
      },
    };

    let createdAssignment: Record<string, unknown> | null = null;
    mock.method(Institution, 'findById', () => mockQueryResult(instRecord));
    mock.method(User, 'findOne', () =>
      mockQueryResult({ _id: officerId, name: 'Officer Two' })
    );
    mock.method(InspectionAssignment, 'countDocuments', async () => 0);
    mock.method(InspectionAssignment, 'updateMany', async () => ({ modifiedCount: 0 }));
    mock.method(InspectionAssignment, 'create', async (doc: Record<string, unknown>) => {
      createdAssignment = {
        _id: assignmentId,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...doc,
      };
      return createdAssignment;
    });
    mock.method(AdminAuditLog, 'create', async (doc: Record<string, unknown>) => ({
      _id: new Types.ObjectId(),
      createdAt: new Date(),
      ...doc,
    }));
    mock.method(User, 'find', () =>
      mockQueryResult([{ _id: officerId, name: 'Officer Two' }])
    );
    mock.method(InstitutionDocumentModel, 'find', () => mockQueryResult([]));
    mock.method(InspectionAssignment, 'find', () =>
      mockQueryResult(createdAssignment ? [createdAssignment] : [])
    );
    mock.method(InspectionReport, 'find', () => mockQueryResult([]));
    mock.method(AdminAuditLog, 'find', () => mockQueryResult([]));

    const assignRes = await requestJson<{
      institution: { assignedOfficerId: string; verificationStatus: string };
    }>(`/api/admin/institutions/${instId.toString()}/assign-officer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
      body: JSON.stringify({
        officerId: officerId.toString(),
        scheduledVisitAt: '2026-12-20',
      }),
    });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.body.data?.institution.assignedOfficerId, officerId.toString());
    assert.ok(createdAssignment?.scheduledDate);
    assert.ok(createdAssignment?.scheduledAt);
    assert.equal(createdAssignment?.visitNumber, 1);
    assert.equal(createdAssignment?.visitPurpose, 'INITIAL_VERIFICATION');

    // Field Officer retrieves the exact assignment created by Admin
    mock.method(Institution, 'find', () => mockQueryResult([instRecord]));
    mock.method(InspectionVisit, 'find', () => mockQueryResult([]));
    const officerListRes = await requestJson<{
      assignments: Array<{ id: string; institutionName: string; status: string }>;
    }>('/api/field-officer/assignments', {
      headers: { Authorization: `Bearer ${makeToken(officerId, 'VERIFICATION_OFFICER')}` },
    });
    assert.equal(officerListRes.status, 200);
    assert.equal(officerListRes.body.data?.assignments.length, 1);
    assert.equal(officerListRes.body.data?.assignments[0].id, assignmentId.toString());
    assert.equal(officerListRes.body.data?.assignments[0].institutionName, 'Hope Orphanage');

    // Field Officer cannot make Admin approval decisions
    const officerDecisionAttempt = await requestJson(
      `/api/admin/institutions/${instId.toString()}/decision`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${makeToken(officerId, 'VERIFICATION_OFFICER')}` },
        body: JSON.stringify({
          decision: 'APPROVED',
          remarks: 'Attempted officer approval',
        }),
      }
    );
    assert.equal(officerDecisionAttempt.status, 403);

    // Admin downloads generated PDF report
    mock.method(Institution, 'exists', async () => ({ _id: instId }));
    mock.method(InspectionReport, 'findOne', () =>
      mockQueryResult({
        _id: new Types.ObjectId(),
        reportCode: 'HRD-INSP-20261220-ABCD',
        visitId: new Types.ObjectId(),
        assignmentId,
        institutionId: instId,
        officerId,
        visitNumber: 1,
        checklistVersion: '1.0.0',
        institutionSnapshot: {
          name: 'Hope Orphanage',
          institutionType: 'ORPHANAGE',
          registrationNumber: 'REG-101',
          description: 'Child care home',
          residentCapacity: 40,
          contactEmail: 'hope@example.org',
          contactPhone: '9876543210',
          addressText: '10 Beach Rd, Visakhapatnam',
          submittedDocuments: [],
        },
        officerSnapshot: {
          name: 'Officer Two',
          email: 'officer2@hridaya.org',
          phone: '9876543210',
        },
        commonFindings: [],
        categoryFindings: [],
        summaryCounts: {
          verified: 25,
          notVerified: 0,
          needsClarification: 0,
          notApplicable: 0,
          total: 25,
        },
        issuesIdentified: [],
        clarificationRequirements: [],
        overallSummary: 'Verified on site.',
        evidenceReferences: [],
        overallOutcome: 'COMPLIANT',
        adminReviewStatus: 'PENDING_ADMIN_REVIEW',
        startedAt: new Date(),
        submittedAt: new Date(),
      })
    );

    const adminPdfRes = await fetch(
      `${baseUrl}/api/admin/institutions/${instId.toString()}/inspection-report/pdf`,
      { headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` } }
    );
    assert.equal(adminPdfRes.status, 200);
    assert.equal(adminPdfRes.headers.get('content-type'), 'application/pdf');
    assert.match(
      adminPdfRes.headers.get('content-disposition') ?? '',
      /^attachment;/
    );
    assert.equal(adminPdfRes.headers.get('cache-control'), 'private, no-store');
    const adminPdfBuf = Buffer.from(await adminPdfRes.arrayBuffer());
    assert.equal(adminPdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');

    const adminInlinePdfRes = await fetch(
      `${baseUrl}/api/admin/institutions/${instId.toString()}/inspection-report/pdf?inline=true`,
      { headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` } }
    );
    assert.equal(adminInlinePdfRes.status, 200);
    assert.equal(adminInlinePdfRes.headers.get('content-type'), 'application/pdf');
    assert.match(
      adminInlinePdfRes.headers.get('content-disposition') ?? '',
      /^inline;/
    );
    const adminInlinePdfBuf = Buffer.from(await adminInlinePdfRes.arrayBuffer());
    assert.equal(adminInlinePdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');

    // Admin evidence stream selects +storageKey cleanly
    const evPath = path.join(tempStorageDir, 'ev-photo.png');
    fs.writeFileSync(evPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    let evSelectArg: unknown;
    mock.method(InspectionEvidence, 'findById', () => {
      const chain = mockQueryResult({
        _id: evidenceId,
        originalName: 'ev-photo.png',
        mimeType: 'image/png',
        storageKey: 'ev-photo.png',
      });
      const origSelect = chain.select;
      chain.select = (fields?: unknown) => {
        evSelectArg = fields;
        return origSelect();
      };
      return chain;
    });
    const evRes = await fetch(
      `${baseUrl}/api/admin/inspections/evidence/${evidenceId.toString()}`,
      { headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` } }
    );
    assert.equal(evRes.status, 200);
    assert.equal(evSelectArg, '+storageKey');
  });

  test('Canonical verification reconciliation: /api/institutions/me, visit acknowledge, and document auth reflect InspectionAssignment & InspectionReport', async () => {
    const repId = new Types.ObjectId();
    const officerId = new Types.ObjectId();
    const otherOfficerId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const assignmentId = new Types.ObjectId();
    const visitId = new Types.ObjectId();
    const reportId = new Types.ObjectId();
    const docId = new Types.ObjectId();

    mock.method(User, 'findById', (id: unknown) => {
      const idStr =
        typeof id === 'string'
          ? id
          : id && typeof (id as { toString?: () => string }).toString === 'function'
            ? (id as { toString: () => string }).toString()
            : '';
      if (idStr === repId.toString()) {
        return mockQueryResult({
          _id: repId,
          id: repId.toString(),
          name: 'Lakshmi Menon',
          email: 'lakshmi@hope.org',
          phone: '9876543210',
          role: 'INSTITUTION_REPRESENTATIVE',
          isActive: true,
        });
      }
      if (idStr === officerId.toString()) {
        return mockQueryResult({
          _id: officerId,
          id: officerId.toString(),
          name: 'Ravi Field Officer',
          role: 'VERIFICATION_OFFICER',
          isActive: true,
        });
      }
      if (idStr === otherOfficerId.toString()) {
        return mockQueryResult({
          _id: otherOfficerId,
          id: otherOfficerId.toString(),
          name: 'Other Officer',
          role: 'VERIFICATION_OFFICER',
          isActive: true,
        });
      }
      return mockQueryResult(null);
    });

    // Institution document has NO legacy verificationTracking fields populated yet
    mock.method(Institution, 'findOne', async (filter: Record<string, unknown>) => {
      if (filter['verificationTracking.assignedOfficerId']) {
        return null;
      }
      return {
        _id: instId,
        name: 'Hope Children Home',
      institutionType: 'ORPHANAGE',
      registrationNumber: 'REG-CANONICAL-01',
      description: 'Dedicated care center.',
      contactEmail: 'hope@example.org',
      contactPhone: '9876543210',
      residentCapacity: 40,
      address: {
        street: '10 Anna Salai',
        city: 'Chennai',
        district: 'Chennai',
        state: 'Tamil Nadu',
        postalCode: '600002',
        country: 'India',
      },
      representatives: [repId],
      documents: [],
      declarationAccepted: true,
      verificationStatus: 'UNDER_REVIEW',
      verificationTracking: {
        visitStatus: 'NOT_SCHEDULED',
        inspectionReportSubmitted: false,
      },
      isActive: true,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-10T00:00:00.000Z'),
      };
    });

    const scheduledAt = new Date('2026-12-18T10:00:00.000Z');
    const submittedAt = new Date('2026-12-18T14:00:00.000Z');

    // Canonical assignment (COMPLETED) + report exist
    mock.method(InspectionAssignment, 'findOne', (filter: Record<string, unknown>) => {
      if (filter.officerId && String(filter.officerId) !== officerId.toString()) {
        return mockQueryResult(null);
      }
      return mockQueryResult({
        _id: assignmentId,
        institutionId: instId,
        officerId,
        status: 'COMPLETED',
        scheduledDate: scheduledAt,
        scheduledAt,
        scheduledTimeSlot: '10:00 AM - 12:00 PM',
        instructions: 'Bring original trust deed.',
        completedAt: submittedAt,
        createdAt: new Date('2026-12-12T00:00:00.000Z'),
      });
    });
    mock.method(InspectionVisit, 'findOne', () =>
      mockQueryResult({
        _id: visitId,
        assignmentId,
        status: 'SUBMITTED',
        submittedAt,
      })
    );
    mock.method(InspectionReport, 'findOne', () =>
      mockQueryResult({
        _id: reportId,
        assignmentId,
        institutionId: instId,
        officerSnapshot: { name: 'Ravi Field Officer', email: 'ravi@hridaya.org', phone: '9888888888' },
        overallOutcome: 'COMPLIANT',
        overallSummary: 'All dormitories and registers verified.',
        submittedAt,
      })
    );

    const meRes = await requestJson<{
      institution: {
        verificationStatus: string;
        verificationTracking: {
          assignedOfficerId: string | null;
          assignedOfficerName: string | null;
          visitStatus: string;
          appointmentTime: string | null;
          inspectionReportSubmitted: boolean;
          inspectionRecommendation: string | null;
          inspectionFindings: string | null;
        };
      };
    }>('/api/institutions/me', {
      headers: { Authorization: `Bearer ${makeToken(repId, 'INSTITUTION_REPRESENTATIVE')}` },
    });

    assert.equal(meRes.status, 200);
    const tracking = meRes.body.data?.institution.verificationTracking;
    assert.ok(tracking);
    assert.equal(tracking.assignedOfficerId, officerId.toString());
    assert.equal(tracking.assignedOfficerName, 'Ravi Field Officer');
    assert.equal(tracking.visitStatus, 'COMPLETED');
    assert.equal(tracking.appointmentTime, '10:00 AM - 12:00 PM');
    assert.equal(tracking.inspectionReportSubmitted, true);
    assert.equal(tracking.inspectionRecommendation, 'APPROVE');
    assert.equal(tracking.inspectionFindings, 'All dormitories and registers verified.');

    // Unassigned officer blocked from private document (403)
    mock.method(InstitutionDocumentModel, 'findById', () =>
      mockQueryResult({
        _id: docId,
        ownerUserId: repId,
        institutionId: instId,
        category: 'REGISTRATION_CERTIFICATE',
        originalFileName: 'reg.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 10,
        storageKey: 'missing-only-to-verify-auth.pdf',
      })
    );
    const otherOfficerDocRes = await fetch(
      `${baseUrl}/api/institutions/documents/${docId.toString()}/content`,
      {
        headers: {
          Authorization: `Bearer ${makeToken(otherOfficerId, 'VERIFICATION_OFFICER')}`,
        },
      }
    );
    assert.equal(otherOfficerDocRes.status, 403);

    // Assigned officer via canonical InspectionAssignment passes ownership check (not 403)
    const assignedOfficerDocRes = await fetch(
      `${baseUrl}/api/institutions/documents/${docId.toString()}/content`,
      {
        headers: {
          Authorization: `Bearer ${makeToken(officerId, 'VERIFICATION_OFFICER')}`,
        },
      }
    );
    assert.notEqual(assignedOfficerDocRes.status, 403);
  });

  test('Admin assignments expose canonical status, missing-binary 404, and Institution reschedule resolution', async () => {
    const adminId = new Types.ObjectId();
    const officerId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const docId = new Types.ObjectId();
    const assignmentId = new Types.ObjectId();

    mockAuthUserLookup(adminId, 'ADMIN', 'Admin Lead');

    let currentAssignment = {
      _id: assignmentId,
      institutionId: instId,
      officerId,
      visitNumber: 1,
      visitPurpose: 'INITIAL_VERIFICATION',
      scheduledDate: new Date('2026-12-16T10:00:00.000Z'),
      scheduledAt: new Date('2026-12-16T10:00:00.000Z'),
      status: 'RESCHEDULE_REQUESTED',
      rescheduleRequest: {
        requestedByRole: 'INSTITUTION_REPRESENTATIVE',
        requestedDate: '2026-12-21T00:00:00.000Z',
        requestedTime: '3:00 PM - 5:00 PM',
        reason: 'Festival holiday on original scheduled date.',
        requestedAt: new Date('2026-12-11T07:30:00.000Z'),
        status: 'PENDING',
      },
      createdAt: new Date('2026-12-10T09:00:00.000Z'),
      updatedAt: new Date('2026-12-11T07:30:00.000Z'),
      auditTrail: [],
      save: async () => undefined,
    };

    mock.method(User, 'find', () =>
      mockQueryResult([{ _id: officerId, name: 'Ravi Officer' }])
    );
    mock.method(User, 'findOne', () =>
      mockQueryResult({
        _id: officerId,
        name: 'Ravi Officer',
        role: 'VERIFICATION_OFFICER',
        isActive: true,
      })
    );
    mock.method(Institution, 'find', () =>
      mockQueryResult([
        {
          _id: instId,
          name: 'Dr. Reddy Foundation',
          institutionType: 'ORPHANAGE',
          description: 'Child welfare home',
          contactEmail: 'info@drf.org',
          contactPhone: '9876543210',
          address: {
            street: '10 Main Rd',
            city: 'Hyderabad',
            state: 'Telangana',
            postalCode: '500001',
            country: 'India',
          },
          documents: [
            {
              documentId: docId,
              category: 'REGISTRATION_CERTIFICATE',
              originalFileName: 'CN_new.pdf',
              mimeType: 'application/pdf',
              sizeBytes: 54919,
              storageKey: 'missing-efe38ad9.pdf',
            },
          ],
          verificationStatus: 'UNDER_REVIEW',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
    );
    mock.method(InstitutionDocumentModel, 'find', () =>
      mockQueryResult([
        {
          _id: docId,
          institutionId: instId,
          category: 'REGISTRATION_CERTIFICATE',
          originalFileName: 'CN_new.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 54919,
          storageKey: 'missing-efe38ad9.pdf',
        },
      ])
    );
    mock.method(InspectionAssignment, 'find', () =>
      mockQueryResult([currentAssignment])
    );
    mock.method(InspectionReport, 'find', () => mockQueryResult([]));
    mock.method(AdminAuditLog, 'find', () => mockQueryResult([]));
    mock.method(AdminAuditLog, 'create', async (doc: Record<string, unknown>) => ({
      _id: new Types.ObjectId(),
      ...doc,
    }));

    // 1. Admin GET /api/admin/institutions shows canonical assignment + pending reschedule + fileAvailable: false
    const listRes = await requestJson<{
      institutions: Array<{
        assignmentId?: string;
        assignmentStatus?: string;
        assignedAt?: string;
        assignedOfficerName?: string;
        documents: Array<{ originalFileName: string; fileAvailable?: boolean }>;
        rescheduleRequest?: { status: string; reason: string; requestedTime?: string };
      }>;
    }>('/api/admin/institutions', {
      headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
    });

    assert.equal(listRes.status, 200);
    const instDto = listRes.body.data?.institutions[0];
    assert.ok(instDto);
    assert.equal(instDto.assignmentId, assignmentId.toString());
    assert.equal(instDto.assignmentStatus, 'RESCHEDULE_REQUESTED');
    assert.equal(instDto.assignedOfficerName, 'Ravi Officer');
    assert.equal(instDto.documents[0]?.fileAvailable, false);
    assert.equal(instDto.rescheduleRequest?.status, 'PENDING');
    assert.equal(instDto.rescheduleRequest?.requestedTime, '3:00 PM - 5:00 PM');

    // 2. Missing binary on Admin document fetch returns clear 404 DOCUMENT_FILE_MISSING
    mock.method(Institution, 'findById', () =>
      mockQueryResult({
        _id: instId,
        name: 'Dr. Reddy Foundation',
        institutionType: 'ORPHANAGE',
        address: { city: 'Hyderabad' },
        documents: [{ documentId: docId }],
      })
    );
    mock.method(InstitutionDocumentModel, 'findOne', () =>
      mockQueryResult({
        _id: docId,
        institutionId: instId,
        originalFileName: 'CN_new.pdf',
        mimeType: 'application/pdf',
        storageKey: 'missing-efe38ad9.pdf',
      })
    );
    const missingDocRes = await requestJson(
      `/api/admin/institutions/${instId.toString()}/documents/${docId.toString()}`,
      { headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` } }
    );
    assert.equal(missingDocRes.status, 404);
    assert.equal(missingDocRes.body.code, 'DOCUMENT_FILE_MISSING');

    // 3. Admin reassign/reschedule marks canonical rescheduleRequest as RESOLVED and assignment SCHEDULED
    mock.method(InspectionAssignment, 'findById', async () => currentAssignment);
    const reassignRes = await requestJson<{ inspection: { status: string } }>(
      `/api/admin/inspections/${assignmentId.toString()}/reassign`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${makeToken(adminId, 'ADMIN')}` },
        body: JSON.stringify({
          officerId: officerId.toString(),
          scheduledAt: '2026-12-21T10:00:00.000Z',
        }),
      }
    );
    assert.equal(reassignRes.status, 200);
    assert.equal(reassignRes.body.data?.inspection.status, 'SCHEDULED');
    assert.equal(currentAssignment.rescheduleRequest.status, 'RESOLVED');
  });
});
