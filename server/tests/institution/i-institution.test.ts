import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { Institution } from '../../src/models/institution.model';
import { User, UserRole } from '../../src/models/user.model';

dotenv.config();

// Safe offline defaults when running unit/integration tests without populated .env
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';

interface ApiResponse<T = unknown> {
  success: boolean;
  code?: string;
  message: string;
  data?: T;
  errors?: Array<{ field: string; message: string }>;
}

interface InstitutionPayload {
  institution: {
    id: string;
    name: string;
    institutionType: string;
    registrationNumber: string | null;
    description: string;
    contactEmail: string;
    contactPhone: string;
    residentCapacity: number | null;
    address: {
      street: string;
      district: string;
      state: string;
      postalCode: string;
      country: string;
    };
    representative: {
      userId: string;
      fullName: string;
      designation: string;
      email: string;
      contactPhone: string;
    };
    verificationStatus: string;
    rejectionReason: string | null;
    isActive: boolean;
  } | null;
}

let server: http.Server;
let baseUrl: string;
let jwtSecret: string;

function signTestJwt(userId: string, role: UserRole): string {
  return jwt.sign({ role }, jwtSecret, { subject: userId, expiresIn: '1h' });
}

function buildValidPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: 'Asha Kiran Children Home',
    institutionType: 'ORPHANAGE',
    registrationNumber: 'reg/ka/2021/0042',
    contactEmail: 'Office@AshaKiran.org',
    contactPhone: '9876543210',
    description: 'Safe residential home and schooling support for 65 children.',
    residentCapacity: 65,
    address: {
      street: '42 Gandhi Bazaar Main Road, Basavanagudi',
      district: 'Bengaluru Urban',
      state: 'Karnataka',
      postalCode: '560004',
    },
    representativeDesignation: 'Managing Trustee',
    representativeContactPhone: '9845012345',
    ...overrides,
  };
}

async function requestJson<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<{ status: number; body: ApiResponse<T> }> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  const body = (await response.json()) as ApiResponse<T>;
  return { status: response.status, body };
}

before(async () => {
  const { env } = await import('../../src/config/env');
  const { createApp } = await import('../../src/app');

  jwtSecret = env.JWT_SECRET;

  // Test through the actual Express application with /api/institutions mounted in server/src/app.ts
  const app = createApp();
  server = await new Promise<http.Server>((resolve) => {
    const srv = app.listen(0, () => resolve(srv));
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(() => {
  mock.restoreAll();
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

describe('Institution Mongoose schema additions & partial index', () => {
  test('persists onboarding fields in Mongoose model while preserving backward compatibility', () => {
    const repId = new Types.ObjectId();
    const doc = new Institution({
      name: 'Seva Sadan',
      institutionType: 'OLD_AGE_HOME',
      registrationNumber: '  reg/mh/2020/9001  ',
      description: 'Senior residential care',
      contactEmail: 'care@sevasadan.org',
      contactPhone: '9876543210',
      residentCapacity: 45,
      address: {
        street: '18 Karve Road',
        city: 'Pune',
        district: 'Pune',
        state: 'Maharashtra',
        postalCode: '411004',
      },
      location: { area: 'Deccan' },
      representatives: [repId],
      representativeProfile: {
        userId: repId,
        designation: 'Superintendent',
        contactPhone: '9822012345',
      },
      verificationStatus: 'PENDING',
    });

    assert.equal(doc.validateSync(), undefined);
    assert.equal(doc.registrationNumber, 'REG/MH/2020/9001');
    assert.equal(doc.residentCapacity, 45);
    assert.equal(doc.address.district, 'Pune');
    assert.equal(doc.representativeProfile?.designation, 'Superintendent');

    const regIndex = Institution.schema
      .indexes()
      .find(
        ([fields, options]) =>
          fields.registrationNumber === 1 &&
          options?.unique === true &&
          typeof options?.partialFilterExpression === 'object'
      );
    assert.ok(regIndex, 'Partial unique index on registrationNumber should exist');
  });
});

describe('POST /api/institutions/register', () => {
  test('submits a valid ORPHANAGE application, sets PENDING status, and persists representative profile', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    let capturedCreateDoc: Record<string, unknown> | undefined;

    mock.method(User, 'findById', () => ({
      select: async (fields: string) => {
        if (fields === 'role isActive') {
          return { _id: repId, role: 'INSTITUTION_REPRESENTATIVE', isActive: true };
        }
        return {
          _id: repId,
          name: 'Priya Nair',
          email: 'priya@ashakiran.org',
          phone: '9845098450',
          role: 'INSTITUTION_REPRESENTATIVE',
          isActive: true,
        };
      },
    }));

    mock.method(Institution, 'findOne', async () => null);
    mock.method(Institution, 'create', async (doc: Record<string, unknown>) => {
      capturedCreateDoc = doc;
      return {
        _id: institutionId,
        ...doc,
        createdAt: new Date('2026-12-09T05:00:00.000Z'),
        updatedAt: new Date('2026-12-09T05:00:00.000Z'),
      };
    });

    const { status, body } = await requestJson<InstitutionPayload>(
      '/api/institutions/register',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(buildValidPayload()),
      }
    );

    assert.equal(status, 201);
    assert.equal(body.success, true);
    assert.ok(body.data?.institution);

    const institution = body.data.institution;
    assert.equal(institution.id, institutionId.toString());
    assert.equal(institution.institutionType, 'ORPHANAGE');
    assert.equal(institution.registrationNumber, 'REG/KA/2021/0042');
    assert.equal(institution.contactEmail, 'office@ashakiran.org');
    assert.equal(institution.residentCapacity, 65);
    assert.equal(institution.address.district, 'Bengaluru Urban');
    assert.equal(institution.verificationStatus, 'PENDING');
    assert.equal(institution.rejectionReason, null);
    assert.equal(institution.representative.userId, repId.toString());
    assert.equal(institution.representative.fullName, 'Priya Nair');
    assert.equal(institution.representative.email, 'priya@ashakiran.org');
    assert.equal(institution.representative.designation, 'Managing Trustee');

    assert.ok(capturedCreateDoc);
    assert.equal(capturedCreateDoc.registrationNumber, 'REG/KA/2021/0042');
    assert.equal(capturedCreateDoc.residentCapacity, 65);
    assert.equal(capturedCreateDoc.verificationStatus, 'PENDING');
    assert.equal((capturedCreateDoc.representatives as Types.ObjectId[]).length, 1);
    assert.equal(
      (capturedCreateDoc.representatives as Types.ObjectId[])[0].toString(),
      repId.toString()
    );
  });

  test('accepts OLD_AGE_HOME institution type and defaults representative phone/description when optional fields are omitted', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', async () => ({
      _id: repId,
      name: 'Ramesh Rao',
      email: 'ramesh@sevasadan.org',
      phone: '9900112233',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));
    mock.method(Institution, 'findOne', async () => null);
    mock.method(Institution, 'create', async (doc: Record<string, unknown>) => ({
      _id: institutionId,
      ...doc,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    const payload = buildValidPayload({
      name: 'Seva Sadan Old Age Home',
      institutionType: 'OLD_AGE_HOME',
    });
    delete payload.description;
    delete payload.representativeContactPhone;

    const { status, body } = await requestJson<InstitutionPayload>(
      '/api/institutions/register',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      }
    );

    assert.equal(status, 201);
    assert.equal(body.data?.institution?.institutionType, 'OLD_AGE_HOME');
    assert.equal(body.data?.institution?.representative.contactPhone, '9900112233');
    assert.equal(body.data?.institution?.verificationStatus, 'PENDING');
  });

  test('rejects missing required fields with HTTP 400 validation errors', async () => {
    const repId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', async () => ({
      _id: repId,
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));

    const { status, body } = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: 'Incomplete Home',
      }),
    });

    assert.equal(status, 400);
    assert.equal(body.success, false);
    assert.equal(body.message, 'Validation failed');
    assert.ok(Array.isArray(body.errors) && body.errors.length > 0);
  });

  test('rejects invalid institutionType with HTTP 400', async () => {
    const repId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', async () => ({
      _id: repId,
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));

    const { status, body } = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildValidPayload({ institutionType: 'HOSPITAL' })),
    });

    assert.equal(status, 400);
    assert.equal(body.success, false);
    assert.ok(
      body.errors?.some(
        (issue) =>
          issue.field === 'institutionType' &&
          issue.message.includes('ORPHANAGE or OLD_AGE_HOME')
      )
    );
  });

  test('rejects unauthenticated requests with HTTP 401', async () => {
    const { status, body } = await requestJson('/api/institutions/register', {
      method: 'POST',
      body: JSON.stringify(buildValidPayload()),
    });

    assert.equal(status, 401);
    assert.equal(body.success, false);
  });

  test('rejects wrong user roles (DONOR and RESTAURANT_REPRESENTATIVE) with HTTP 403', async () => {
    for (const role of ['DONOR', 'RESTAURANT_REPRESENTATIVE'] as const) {
      const userId = new Types.ObjectId();
      const token = signTestJwt(userId.toString(), role);

      mock.method(User, 'findById', async () => ({
        _id: userId,
        role,
        isActive: true,
      }));

      const { status, body } = await requestJson('/api/institutions/register', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(buildValidPayload()),
      });

      assert.equal(status, 403);
      assert.equal(body.success, false);
      mock.restoreAll();
    }
  });

  test('prevents duplicate active applications for the same representative with HTTP 409', async () => {
    const repId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', async () => ({
      _id: repId,
      name: 'Priya Nair',
      email: 'priya@ashakiran.org',
      phone: '9845098450',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));
    mock.method(Institution, 'findOne', async () => ({
      _id: new Types.ObjectId(),
      verificationStatus: 'PENDING',
      isActive: true,
    }));

    let createCalled = false;
    mock.method(Institution, 'create', async () => {
      createCalled = true;
      return {};
    });

    const { status, body } = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildValidPayload()),
    });

    assert.equal(status, 409);
    assert.equal(body.success, false);
    assert.equal(body.code, 'DUPLICATE_INSTITUTION_APPLICATION');
    assert.equal(createCalled, false);
  });

  test('prevents duplicate registration numbers with HTTP 409', async () => {
    const repId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', async () => ({
      _id: repId,
      name: 'Priya Nair',
      email: 'priya@ashakiran.org',
      phone: '9845098450',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));
    mock.method(Institution, 'findOne', async (query: Record<string, unknown>) => {
      if ('registrationNumber' in query) {
        return { _id: new Types.ObjectId(), registrationNumber: 'REG/KA/2021/0042' };
      }
      return null;
    });

    let createCalled = false;
    mock.method(Institution, 'create', async () => {
      createCalled = true;
      return {};
    });

    const { status, body } = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildValidPayload()),
    });

    assert.equal(status, 409);
    assert.equal(body.success, false);
    assert.equal(body.code, 'DUPLICATE_REGISTRATION_NUMBER');
    assert.equal(createCalled, false);
  });

  test('enforces application ownership by rejecting frontend-supplied userId/representativeId', async () => {
    const repId = new Types.ObjectId();
    const spoofedOtherId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', async () => ({
      _id: repId,
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));

    let createCalled = false;
    mock.method(Institution, 'create', async () => {
      createCalled = true;
      return {};
    });

    const { status, body } = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(
        buildValidPayload({ userId: spoofedOtherId.toString() })
      ),
    });

    assert.equal(status, 400);
    assert.equal(body.success, false);
    assert.equal(createCalled, false);
  });

  test('blocks self-approval attempts by rejecting verificationStatus APPROVED', async () => {
    const repId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', async () => ({
      _id: repId,
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));

    let createCalled = false;
    mock.method(Institution, 'create', async () => {
      createCalled = true;
      return {};
    });

    const { status, body } = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildValidPayload({ verificationStatus: 'APPROVED' })),
    });

    assert.equal(status, 400);
    assert.equal(body.success, false);
    assert.ok(
      body.errors?.some(
        (issue) =>
          issue.field === 'verificationStatus' &&
          issue.message.includes('cannot be self-approved')
      )
    );
    assert.equal(createCalled, false);
  });
});

describe('GET /api/institutions/me', () => {
  test('returns null when representative has no institution application yet', async () => {
    const repId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', async () => ({
      _id: repId,
      name: 'Priya Nair',
      email: 'priya@ashakiran.org',
      phone: '9845098450',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));
    mock.method(Institution, 'findOne', async () => null);

    const { status, body } = await requestJson<InstitutionPayload>(
      '/api/institutions/me',
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data?.institution, null);
  });

  test('returns existing institution profile and verification status (including REJECTED feedback)', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', async () => ({
      _id: repId,
      name: 'Priya Nair',
      email: 'priya@ashakiran.org',
      phone: '9845098450',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));
    mock.method(Institution, 'findOne', async () => ({
      _id: institutionId,
      name: 'Asha Kiran Children Home',
      institutionType: 'ORPHANAGE',
      registrationNumber: 'REG/KA/2021/0042',
      description: 'Residential care for children',
      contactEmail: 'office@ashakiran.org',
      contactPhone: '9876543210',
      residentCapacity: 65,
      address: {
        street: '42 Gandhi Bazaar Main Road',
        city: 'Bengaluru Urban',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        postalCode: '560004',
        country: 'India',
      },
      representativeProfile: {
        userId: repId,
        designation: 'Managing Trustee',
        contactPhone: '9845012345',
      },
      verificationStatus: 'REJECTED',
      rejectionReason: 'Registration certificate number could not be matched during review.',
      isActive: true,
      createdAt: new Date('2026-12-09T05:00:00.000Z'),
      updatedAt: new Date('2026-12-09T05:00:00.000Z'),
    }));

    const { status, body } = await requestJson<InstitutionPayload>(
      '/api/institutions/me',
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data?.institution?.id, institutionId.toString());
    assert.equal(body.data?.institution?.verificationStatus, 'REJECTED');
    assert.equal(
      body.data?.institution?.rejectionReason,
      'Registration certificate number could not be matched during review.'
    );
    assert.equal(body.data?.institution?.registrationNumber, 'REG/KA/2021/0042');
    assert.equal(body.data?.institution?.residentCapacity, 65);
    assert.equal(body.data?.institution?.representative.designation, 'Managing Trustee');
  });

  test('rejects non-institution role from GET /api/institutions/me with HTTP 403', async () => {
    const donorId = new Types.ObjectId();
    const token = signTestJwt(donorId.toString(), 'DONOR');

    mock.method(User, 'findById', async () => ({
      _id: donorId,
      role: 'DONOR',
      isActive: true,
    }));

    const { status, body } = await requestJson('/api/institutions/me', {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(status, 403);
    assert.equal(body.success, false);
  });
});
