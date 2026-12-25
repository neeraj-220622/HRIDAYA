import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import mongoose, { Types } from 'mongoose';
import { Restaurant } from '../src/models/restaurant.model';
import { User, UserRole } from '../src/models/user.model';
import { googleOAuthClient } from '../src/utils/googleAuth';

dotenv.config();

const testUploadDir = path.join(os.tmpdir(), `hridaya-test-uploads-${Date.now()}`);
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';
process.env.GOOGLE_CLIENT_ID ||= 'test-google-client-id.apps.googleusercontent.com';
process.env.UPLOAD_DIR = testUploadDir;

let server: http.Server;
let baseUrl: string;
let jwtSecret: string;

const VALID_PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
const VALID_PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

function buildRestaurantFormData(
  overrides: Record<string, string | null> = {},
  files: {
    fssaiCertificate?: { bytes: Buffer; name: string; type: string } | null;
    ownerIdentityProof?: { bytes: Buffer; name: string; type: string } | null;
  } = {}
): FormData {
  const defaults: Record<string, string> = {
    name: 'Asha Rao',
    email: 'greenleaf@example.com',
    phone: '9876543210',
    password: 'StrongPass123',
    role: 'RESTAURANT_REPRESENTATIVE',
    restaurantName: 'Green Leaf Restaurant',
    businessType: 'Restaurant',
    ownerName: 'Asha Rao',
    numberOfOutlets: '1',
    ownerFullName: 'Asha Rao',
    mobileNumber: '9876543210',
    doorNumber: '42, Green Leaf Plaza',
    street: 'Marine Drive Road',
    city: 'Kochi',
    district: 'Ernakulam',
    state: 'Kerala',
    pinCode: '682031',
    fssaiNumber: '12345678901234',
    fssaiCategory: 'State Licence',
  };

  const form = new FormData();
  for (const [key, value] of Object.entries(defaults)) {
    const override = overrides[key];
    if (override === null) continue;
    form.append(key, override ?? value);
  }

  const fssai =
    files.fssaiCertificate === undefined
      ? { bytes: VALID_PDF_BYTES, name: 'fssai.pdf', type: 'application/pdf' }
      : files.fssaiCertificate;
  const idProof =
    files.ownerIdentityProof === undefined
      ? { bytes: VALID_PNG_BYTES, name: 'owner-id.png', type: 'image/png' }
      : files.ownerIdentityProof;

  if (fssai) {
    form.append(
      'fssaiCertificate',
      new Blob([new Uint8Array(fssai.bytes)], { type: fssai.type }),
      fssai.name
    );
  }
  if (idProof) {
    form.append(
      'ownerIdentityProof',
      new Blob([new Uint8Array(idProof.bytes)], { type: idProof.type }),
      idProof.name
    );
  }

  return form;
}

before(async () => {
  const { env } = await import('../src/config/env');
  const { createApp } = await import('../src/app');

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
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
  await fs.rm(testUploadDir, { recursive: true, force: true });
});

describe('POST /api/auth/register/restaurant (Traditional Restaurant Signup)', () => {
  test('creates User and Restaurant atomically with SUBMITTED status and private documents', async () => {
    const userId = new Types.ObjectId();
    const restaurantId = new Types.ObjectId();
    let capturedRestaurantDoc: Record<string, unknown> | undefined;

    mock.method(mongoose, 'startSession', async () => {
      throw new Error('Transaction numbers are only allowed on a replica set');
    });
    mock.method(User, 'findOne', async () => null);
    mock.method(Restaurant, 'findOne', async () => null);
    mock.method(User, 'create', async (doc: Record<string, unknown>) => ({
      _id: userId,
      name: doc.name,
      email: doc.email,
      role: doc.role,
    }));
    mock.method(Restaurant, 'create', async (doc: Record<string, unknown>) => {
      capturedRestaurantDoc = doc;
      return {
        _id: restaurantId,
        ...doc,
      };
    });

    const res = await fetch(`${baseUrl}/api/auth/register/restaurant`, {
      method: 'POST',
      body: buildRestaurantFormData(),
    });
    const body = (await res.json()) as {
      success: boolean;
      data?: {
        user: Record<string, unknown>;
        restaurant: Record<string, unknown>;
      };
    };

    assert.equal(res.status, 201);
    assert.equal(body.success, true);
    assert.equal(body.data?.user.role, 'RESTAURANT_REPRESENTATIVE');
    assert.equal(body.data?.restaurant.applicationStatus, 'SUBMITTED');
    assert.equal(body.data?.restaurant.userId, userId.toString());
    assert.equal('passwordHash' in (body.data?.user ?? {}), false);
    assert.equal('privateDocuments' in (body.data?.restaurant ?? {}), false);
    assert.ok(capturedRestaurantDoc);
    assert.equal(
      String(capturedRestaurantDoc.fssaiCertificateDocumentId).startsWith('doc_'),
      true
    );
    assert.equal(
      String(capturedRestaurantDoc.ownerIdentityDocumentId).startsWith('doc_'),
      true
    );
  });

  test('rolls back created User and stored files if Restaurant creation fails', async () => {
    const userId = new Types.ObjectId();
    let deletedUserId: unknown;

    mock.method(mongoose, 'startSession', async () => {
      throw new Error('Transaction numbers are only allowed on a replica set');
    });
    mock.method(User, 'findOne', async () => null);
    mock.method(Restaurant, 'findOne', async () => null);
    mock.method(User, 'create', async () => ({
      _id: userId,
      name: 'Asha Rao',
      email: 'greenleaf@example.com',
      role: 'RESTAURANT_REPRESENTATIVE',
    }));
    mock.method(Restaurant, 'create', async () => {
      throw new Error('Simulated DB failure');
    });
    mock.method(User, 'deleteOne', async (query: Record<string, unknown>) => {
      deletedUserId = query._id;
      return { deletedCount: 1 };
    });

    const res = await fetch(`${baseUrl}/api/auth/register/restaurant`, {
      method: 'POST',
      body: buildRestaurantFormData(),
    });

    assert.equal(res.status, 500);
    assert.equal(String(deletedUserId), userId.toString());
  });

  test('rejects invalid file content (spoofed magic bytes) with HTTP 400', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register/restaurant`, {
      method: 'POST',
      body: buildRestaurantFormData({}, {
        fssaiCertificate: {
          bytes: Buffer.from('not-a-real-pdf-file'),
          name: 'fake.pdf',
          type: 'application/pdf',
        },
      }),
    });
    const body = (await res.json()) as { success: boolean; message: string };

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
  });

  test('rejects duplicate email with HTTP 409', async () => {
    mock.method(User, 'findOne', async () => ({ _id: new Types.ObjectId() }));

    const res = await fetch(`${baseUrl}/api/auth/register/restaurant`, {
      method: 'POST',
      body: buildRestaurantFormData(),
    });

    assert.equal(res.status, 409);
  });
});

describe('Google Restaurant signup & POST /api/restaurants/onboarding', () => {
  test('new Google RESTAURANT_REPRESENTATIVE signs up then submits onboarding linked to User', async () => {
    const userId = new Types.ObjectId();
    const restaurantId = new Types.ObjectId();

    mock.method(googleOAuthClient, 'verifyIdToken', async () => ({
      aud: process.env.GOOGLE_CLIENT_ID,
      iss: 'https://accounts.google.com',
      exp: Math.floor(Date.now() / 1000) + 3600,
      sub: 'google-rest-sub-1',
      email: 'google.rest@example.com',
      email_verified: true,
      name: 'Google Kitchen',
    }));
    mock.method(User, 'findOne', async () => null);
    mock.method(User, 'create', async (doc: Record<string, unknown>) => ({
      _id: userId,
      name: doc.name,
      email: doc.email,
      role: doc.role,
    }));
    mock.method(Restaurant, 'findOne', () => ({
      select: async () => null,
    }));

    const googleRes = await fetch(`${baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        credential: 'valid-google-token',
        phone: '9876543210',
        role: 'RESTAURANT_REPRESENTATIVE',
      }),
    });
    const googleBody = (await googleRes.json()) as {
      success: boolean;
      data?: {
        user: { id: string; role: string; restaurantApplicationStatus: string | null };
        token?: string;
        verificationToken?: string;
        requiresEmailVerification: boolean;
      };
    };

    assert.equal(googleRes.status, 201);
    assert.equal(googleBody.data?.user.role, 'RESTAURANT_REPRESENTATIVE');
    assert.equal(googleBody.data?.user.restaurantApplicationStatus, null);
    assert.equal(googleBody.data?.requiresEmailVerification, true);
    assert.ok(googleBody.data?.verificationToken);
    assert.equal(googleBody.data?.token, undefined);

    mock.restoreAll();

    // Simulate the completed OTP step before testing the protected onboarding route.
    mock.method(User, 'findById', (id: string) => ({
      _id: id,
      role: 'RESTAURANT_REPRESENTATIVE' as UserRole,
      isActive: true,
      select: async () => ({
        _id: userId,
        role: 'RESTAURANT_REPRESENTATIVE' as UserRole,
        isActive: true,
        emailVerified: true,
      }),
    }));
    mock.method(Restaurant, 'findOne', async () => null);
    mock.method(Restaurant, 'create', async (doc: Record<string, unknown>) => ({
      _id: restaurantId,
      ...doc,
    }));

    const onboardingForm = buildRestaurantFormData({
      name: null,
      email: null,
      phone: null,
      password: null,
      role: null,
    });

    const onboardRes = await fetch(`${baseUrl}/api/restaurants/onboarding`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt.sign(
          { role: 'RESTAURANT_REPRESENTATIVE' },
          jwtSecret,
          { subject: userId.toString(), expiresIn: '1d' }
        )}`,
      },
      body: onboardingForm,
    });
    const onboardBody = (await onboardRes.json()) as {
      success: boolean;
      data?: { restaurant: { userId: string; applicationStatus: string } };
    };

    assert.equal(onboardRes.status, 201);
    assert.equal(onboardBody.data?.restaurant.userId, userId.toString());
    assert.equal(onboardBody.data?.restaurant.applicationStatus, 'SUBMITTED');
  });

  test('prevents duplicate restaurant onboarding for the same User with HTTP 409', async () => {
    const userId = new Types.ObjectId();
    const token = jwt.sign({ role: 'RESTAURANT_REPRESENTATIVE' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: '1d',
    });

    mock.method(User, 'findById', () => ({
      _id: userId,
      role: 'RESTAURANT_REPRESENTATIVE' as UserRole,
      isActive: true,
      select: async () => ({
        _id: userId,
        role: 'RESTAURANT_REPRESENTATIVE' as UserRole,
        isActive: true,
        emailVerified: true,
      }),
    }));
    mock.method(Restaurant, 'findOne', async () => ({
      _id: new Types.ObjectId(),
      userId,
      applicationStatus: 'SUBMITTED',
    }));

    const res = await fetch(`${baseUrl}/api/restaurants/onboarding`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: buildRestaurantFormData({
        name: null,
        email: null,
        phone: null,
        password: null,
        role: null,
      }),
    });
    const body = (await res.json()) as { code?: string };

    assert.equal(res.status, 409);
    assert.equal(body.code, 'RESTAURANT_APPLICATION_EXISTS');
  });
});

describe('Approval protection & Admin-only document access', () => {
  test('blocks unapproved restaurant from dashboard access (403) and allows APPROVED (200)', async () => {
    const userId = new Types.ObjectId();
    const token = jwt.sign({ role: 'RESTAURANT_REPRESENTATIVE' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: '1d',
    });

    for (const statusValue of [
      'SUBMITTED',
      'PENDING_REVIEW',
      'UNDER_REVIEW',
      'CORRECTION_REQUIRED',
      'REJECTED',
    ]) {
      mock.restoreAll();
      mock.method(User, 'findById', () => ({
        select: async () => ({
          _id: userId,
          role: 'RESTAURANT_REPRESENTATIVE' as UserRole,
          isActive: true,
        }),
      }));
      mock.method(Restaurant, 'findOne', () => ({
        select: async () => ({ applicationStatus: statusValue }),
      }));

      const blockedRes = await fetch(`${baseUrl}/api/restaurants/dashboard-access`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(blockedRes.status, 403);
    }

    mock.restoreAll();

    mock.method(User, 'findById', () => ({
      select: async () => ({
        _id: userId,
        role: 'RESTAURANT_REPRESENTATIVE' as UserRole,
        isActive: true,
      }),
    }));
    mock.method(Restaurant, 'findOne', () => ({
      select: async () => ({ applicationStatus: 'APPROVED' }),
    }));

    const allowedRes = await fetch(`${baseUrl}/api/restaurants/dashboard-access`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(allowedRes.status, 200);

    // Non-approved restaurants can still check /api/restaurants/me status page data
    mock.restoreAll();
    mock.method(User, 'findById', () => ({
      select: async () => ({
        _id: userId,
        role: 'RESTAURANT_REPRESENTATIVE' as UserRole,
        isActive: true,
      }),
    }));
    mock.method(Restaurant, 'findOne', () => ({
      select: async () => ({
        _id: new Types.ObjectId(),
        userId,
        restaurantName: 'Pending Kitchen',
        businessType: 'Restaurant',
        ownerName: 'Asha',
        ownerFullName: 'Asha',
        mobileNumber: '9876543210',
        doorNumber: '12',
        street: 'MG Road',
        city: 'Kochi',
        district: 'Ernakulam',
        state: 'Kerala',
        pinCode: '682001',
        numberOfOutlets: 1,
        fssaiNumber: '12345678901234',
        fssaiCategory: 'State Licence',
        applicationStatus: 'REJECTED',
        rejectionReason: 'Incomplete FSSAI scan',
        submittedAt: new Date(),
      }),
    }));
    const meRes = await fetch(`${baseUrl}/api/restaurants/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const meBody = (await meRes.json()) as {
      data?: { restaurant?: { applicationStatus?: string; rejectionReason?: string } };
    };
    assert.equal(meRes.status, 200);
    assert.equal(meBody.data?.restaurant?.applicationStatus, 'REJECTED');
  });

  test('blocks non-admin user from accessing verification documents (403)', async () => {
    const userId = new Types.ObjectId();
    const token = jwt.sign({ role: 'RESTAURANT_REPRESENTATIVE' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: '1d',
    });

    mock.method(User, 'findById', () => ({
      select: async () => ({
        _id: userId,
        role: 'RESTAURANT_REPRESENTATIVE' as UserRole,
        isActive: true,
      }),
    }));

    const res = await fetch(
      `${baseUrl}/api/restaurants/${new Types.ObjectId().toString()}/documents/doc_123`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.equal(res.status, 403);
  });

  test('login and returning Google login include restaurantApplicationStatus for RESTAURANT_REPRESENTATIVE', async () => {
    const userId = new Types.ObjectId();
    const passwordHash = await bcrypt.hash('StrongPass123', 10);

    // 1. Traditional login with SUBMITTED application
    mock.method(User, 'findOne', () => ({
      select: async () => ({
        _id: userId,
        name: 'Asha Rao',
        email: 'asha@greenleaf.example.com',
        role: 'RESTAURANT_REPRESENTATIVE' as UserRole,
        authProvider: 'LOCAL',
        isActive: true,
        passwordHash,
      }),
    }));
    mock.method(Restaurant, 'findOne', () => ({
      select: async () => ({ applicationStatus: 'SUBMITTED' }),
    }));

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'asha@greenleaf.example.com',
        password: 'StrongPass123',
      }),
    });
    const loginBody = (await loginRes.json()) as {
      data?: { user: { restaurantApplicationStatus?: string | null } };
    };
    assert.equal(loginRes.status, 200);
    assert.equal(loginBody.data?.user.restaurantApplicationStatus, 'SUBMITTED');

    mock.restoreAll();

    // 2. Returning Google login with APPROVED application (no duplicate User created)
    mock.method(googleOAuthClient, 'verifyIdToken', async () => ({
      aud: process.env.GOOGLE_CLIENT_ID,
      iss: 'https://accounts.google.com',
      exp: Math.floor(Date.now() / 1000) + 3600,
      sub: 'google-rest-existing',
      email: 'google.approved@example.com',
      email_verified: true,
      name: 'Approved Kitchen',
    }));
    mock.method(User, 'findOne', async () => ({
      _id: userId,
      name: 'Approved Kitchen',
      email: 'google.approved@example.com',
      role: 'RESTAURANT_REPRESENTATIVE' as UserRole,
      authProvider: 'GOOGLE',
      googleId: 'google-rest-existing',
      isActive: true,
      emailVerified: true,
      emailOtpVerified: true,
    }));
    const createUserMock = mock.method(User, 'create', async () => {
      throw new Error('Should not create duplicate user');
    });
    mock.method(Restaurant, 'findOne', () => ({
      select: async () => ({ applicationStatus: 'APPROVED' }),
    }));

    const googleRes = await fetch(`${baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'valid-google-token' }),
    });
    const googleBody = (await googleRes.json()) as {
      data?: { user: { restaurantApplicationStatus?: string | null } };
    };
    assert.equal(googleRes.status, 200);
    assert.equal(googleBody.data?.user.restaurantApplicationStatus, 'APPROVED');
    assert.equal(createUserMock.mock.callCount(), 0);
  });
});
