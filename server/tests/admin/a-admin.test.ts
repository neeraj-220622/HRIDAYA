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
  InspectionReport,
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
    assert.equal(instDocSelectArg, '+storageKey');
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

    mock.method(Restaurant, 'findById', async () => restRecord);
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
});
