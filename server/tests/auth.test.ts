import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../src/config/env';
import { createOccasionSchema } from '../src/features/donor/d-donor.validator';
import { User, UserRole } from '../src/models/user.model';
import { emailDeliveryStore } from '../src/services/email.service';
import { emailVerificationStore } from '../src/services/emailVerification.service';

import { googleOAuthClient } from '../src/utils/googleAuth';

dotenv.config();

// Provide safe test defaults when running offline without a populated .env
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';
process.env.GOOGLE_CLIENT_ID ||= 'test-google-client-id.apps.googleusercontent.com';

interface ApiResponse<T = unknown> {
  success: boolean;
  code?: string;
  message: string;
  data?: T;
  errors?: Array<{ field: string; message: string }>;
  database?: string;
  timestamp?: string;
}

let server: http.Server;
let baseUrl: string;
let jwtSecret: string;
let googleClientId: string | undefined;
let envConfig: { GOOGLE_CLIENT_ID?: string };
let authenticateFn: express.RequestHandler;
let authorizeRolesFn: (...roles: UserRole[]) => express.RequestHandler;
let errorHandlerFn: express.ErrorRequestHandler;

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
  const { env } = await import('../src/config/env');
  const { createApp } = await import('../src/app');
  const { authenticate, authorizeRoles } = await import('../src/middleware/auth.middleware');
  const { errorHandler } = await import('../src/middleware/error.middleware');

  jwtSecret = env.JWT_SECRET;
  googleClientId = env.GOOGLE_CLIENT_ID;
  envConfig = env;
  authenticateFn = authenticate;
  authorizeRolesFn = authorizeRoles;
  errorHandlerFn = errorHandler;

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

describe('POST /api/auth/register', () => {
  test('registers a valid public role user, hashes password, and excludes passwordHash and JWT', async () => {
    let capturedCreateArg: Record<string, unknown> | undefined;
    const generatedId = new Types.ObjectId();

    mock.method(User, 'findOne', async () => null);
    mock.method(emailDeliveryStore, 'sendEmail', async () => ({
      delivered: true,
      provider: 'dev-log' as const,
    }));
    mock.method(User, 'create', async (doc: Record<string, unknown>) => {
      capturedCreateArg = doc;
      return {
        _id: generatedId,
        name: doc.name,
        email: doc.email,
        phone: doc.phone,
        passwordHash: doc.passwordHash,
        role: doc.role,
        isActive: true,
        emailVerified: doc.emailVerified,
      };
    });

    const { status, body } = await requestJson<{
      user: { id: string; name: string; email: string; role: string; emailVerified?: boolean };
      requiresEmailVerification?: boolean;
      token?: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: '  Test Donor  ',
        email: '  Donor@Example.COM  ',
        phone: '9876543210',
        password: 'StrongPass123',
        role: 'DONOR',
      }),
    });

    assert.equal(status, 201);
    assert.equal(body.success, true);
    assert.equal(
      body.message,
      'Registration successful. Please verify your email address using the code sent to your inbox.'
    );
    assert.equal(body.data?.requiresEmailVerification, true);
    assert.deepEqual(body.data?.user, {
      id: generatedId.toString(),
      name: 'Test Donor',
      email: 'donor@example.com',
      role: 'DONOR',
      emailVerified: false,
    });
    assert.equal('token' in (body.data ?? {}), false);
    assert.equal('passwordHash' in (body.data?.user ?? {}), false);

    assert.ok(capturedCreateArg);
    assert.equal('password' in capturedCreateArg, false);
    assert.equal(typeof capturedCreateArg.passwordHash, 'string');
    assert.notEqual(capturedCreateArg.passwordHash, 'StrongPass123');
    assert.equal(
      await bcrypt.compare('StrongPass123', String(capturedCreateArg.passwordHash)),
      true
    );
  });

  test('rejects duplicate email with HTTP 409', async () => {
    mock.method(User, 'findOne', async () => ({
      _id: new Types.ObjectId(),
      email: 'donor@example.com',
    }));
    const createMock = mock.method(User, 'create', async () => {
      throw new Error('Should not be called');
    });

    const { status, body } = await requestJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Donor',
        email: 'donor@example.com',
        phone: '9876543210',
        password: 'StrongPass123',
        role: 'DONOR',
      }),
    });

    assert.equal(status, 409);
    assert.equal(body.success, false);
    assert.equal(createMock.mock.callCount(), 0);
  });

  test('handles concurrent MongoDB E11000 duplicate key race as HTTP 409', async () => {
    mock.method(User, 'findOne', async () => null);
    mock.method(User, 'create', async () => {
      throw Object.assign(new Error('E11000 duplicate key error'), {
        code: 11000,
        keyPattern: { email: 1 },
      });
    });

    const { status, body } = await requestJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Donor',
        email: 'donor@example.com',
        phone: '9876543210',
        password: 'StrongPass123',
        role: 'DONOR',
      }),
    });

    assert.equal(status, 409);
    assert.equal(body.success, false);
  });

  test('rejects invalid email with HTTP 400', async () => {
    const { status, body } = await requestJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Donor',
        email: 'not-an-email',
        phone: '9876543210',
        password: 'StrongPass123',
        role: 'DONOR',
      }),
    });

    assert.equal(status, 400);
    assert.equal(body.success, false);
  });

  test('rejects invalid Indian phone number with HTTP 400', async () => {
    const { status, body } = await requestJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Donor',
        email: 'donor@example.com',
        phone: '12345',
        password: 'StrongPass123',
        role: 'DONOR',
      }),
    });

    assert.equal(status, 400);
    assert.equal(body.success, false);
  });

  test('rejects missing required fields with HTTP 400', async () => {
    const { status, body } = await requestJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'donor@example.com' }),
    });

    assert.equal(status, 400);
    assert.equal(body.success, false);
  });

  test('rejects weak passwords with HTTP 400', async () => {
    const weakPasswords = ['Short1A', 'alllowercase123', 'ALLUPPERCASE123', 'NoNumbersHere'];

    for (const password of weakPasswords) {
      const { status, body } = await requestJson('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Test Donor',
          email: 'donor@example.com',
          phone: '9876543210',
          password,
          role: 'DONOR',
        }),
      });

      assert.equal(status, 400, `Password "${password}" should be rejected`);
      assert.equal(body.success, false);
    }
  });

  test('rejects ADMIN and VERIFICATION_OFFICER public registrations before DB creation', async () => {
    const createMock = mock.method(User, 'create', async () => {
      throw new Error('Should not be called');
    });

    for (const role of ['ADMIN', 'VERIFICATION_OFFICER']) {
      const { status, body } = await requestJson('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Privileged User',
          email: 'priv@example.com',
          phone: '9876543210',
          password: 'StrongPass123',
          role,
        }),
      });

      assert.equal(status, 400, `Role ${role} should be rejected`);
      assert.equal(body.success, false);
    }

    assert.equal(createMock.mock.callCount(), 0);
  });
});

describe('POST /api/auth/login', () => {
  test('authenticates valid credentials and returns safe user plus JWT with sub and role', async () => {
    const userId = new Types.ObjectId();
    const passwordHash = await bcrypt.hash('StrongPass123', 10);

    mock.method(User, 'findOne', () => ({
      select: async (projection: string) => {
        assert.equal(projection, '+passwordHash');
        return {
          _id: userId,
          name: 'Test Donor',
          email: 'donor@example.com',
          role: 'DONOR' as UserRole,
          isActive: true,
          passwordHash,
        };
      },
    }));

    const { status, body } = await requestJson<{
      user: { id: string; name: string; email: string; role: string };
      token: string;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: '  Donor@Example.COM  ',
        password: 'StrongPass123',
      }),
    });

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.message, 'Login successful');
    assert.deepEqual(body.data?.user, {
      id: userId.toString(),
      name: 'Test Donor',
      email: 'donor@example.com',
      role: 'DONOR',
    });
    assert.equal('passwordHash' in (body.data?.user ?? {}), false);
    assert.ok(body.data?.token);

    const decoded = jwt.verify(body.data.token, jwtSecret) as jwt.JwtPayload;
    assert.equal(decoded.sub, userId.toString());
    assert.equal(decoded.role, 'DONOR');
    assert.equal('passwordHash' in decoded, false);
    assert.ok(decoded.exp && decoded.iat && decoded.exp - decoded.iat === 86400);
  });

  test('rejects incorrect password, unknown email, and inactive account with same generic 401 message', async () => {
    const passwordHash = await bcrypt.hash('StrongPass123', 10);

    // 1. Unknown email
    mock.method(User, 'findOne', () => ({
      select: async () => null,
    }));
    const unknownRes = await requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'missing@example.com', password: 'StrongPass123' }),
    });
    assert.equal(unknownRes.status, 401);
    assert.equal(unknownRes.body.success, false);

    mock.restoreAll();

    // 2. Incorrect password
    mock.method(User, 'findOne', () => ({
      select: async () => ({
        _id: new Types.ObjectId(),
        name: 'Test Donor',
        email: 'donor@example.com',
        role: 'DONOR',
        isActive: true,
        passwordHash,
      }),
    }));
    const wrongPassRes = await requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'donor@example.com', password: 'WrongPassword123' }),
    });
    assert.equal(wrongPassRes.status, 401);
    assert.equal(wrongPassRes.body.success, false);
    assert.equal(wrongPassRes.body.message, unknownRes.body.message);

    mock.restoreAll();

    // 3. Inactive account
    mock.method(User, 'findOne', () => ({
      select: async () => ({
        _id: new Types.ObjectId(),
        name: 'Inactive Donor',
        email: 'inactive@example.com',
        role: 'DONOR',
        isActive: false,
        passwordHash,
      }),
    }));
    const inactiveRes = await requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'inactive@example.com', password: 'StrongPass123' }),
    });
    assert.equal(inactiveRes.status, 401);
    assert.equal(inactiveRes.body.success, false);
    assert.equal(inactiveRes.body.message, unknownRes.body.message);
  });
});

describe('JWT middleware & GET /api/auth/me', () => {
  test('accepts valid JWT, fetches current user from MongoDB, and excludes passwordHash', async () => {
    const userId = new Types.ObjectId();
    const token = jwt.sign({ role: 'DONOR' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: '1d',
    });

    mock.method(User, 'findById', async (id: string) => {
      assert.equal(id, userId.toString());
      return {
        _id: userId,
        name: 'Test Donor',
        email: 'donor@example.com',
        role: 'DONOR' as UserRole,
        isActive: true,
      };
    });

    const { status, body } = await requestJson<{
      user: { id: string; name: string; email: string; role: string };
    }>('/api/auth/me', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.message, 'User fetched successfully');
    assert.deepEqual(body.data?.user, {
      id: userId.toString(),
      name: 'Test Donor',
      email: 'donor@example.com',
      role: 'DONOR',
    });
    assert.equal('passwordHash' in (body.data?.user ?? {}), false);
  });

  test('rejects missing, malformed, invalid, and expired tokens with HTTP 401', async () => {
    const userId = new Types.ObjectId();
    const invalidToken = jwt.sign({ role: 'DONOR' }, 'wrong-secret-key-at-least-32-characters', {
      subject: userId.toString(),
    });
    const expiredToken = jwt.sign({ role: 'DONOR' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: -10,
    });

    const cases: Array<{ label: string; headers?: Record<string, string> }> = [
      { label: 'missing token' },
      { label: 'malformed header without Bearer', headers: { Authorization: 'Basic abc' } },
      { label: 'malformed header with empty Bearer', headers: { Authorization: 'Bearer ' } },
      { label: 'invalid JWT signature', headers: { Authorization: `Bearer ${invalidToken}` } },
      { label: 'expired JWT', headers: { Authorization: `Bearer ${expiredToken}` } },
    ];

    for (const c of cases) {
      const { status, body } = await requestJson('/api/auth/me', {
        method: 'GET',
        headers: c.headers,
      });
      assert.equal(status, 401, `Expected 401 for ${c.label}`);
      assert.equal(body.success, false);
    }
  });

  test('rejects deleted or inactive user on GET /api/auth/me with HTTP 401', async () => {
    const userId = new Types.ObjectId();
    const token = jwt.sign({ role: 'DONOR' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: '1d',
    });

    mock.method(User, 'findById', async () => null);
    const deletedRes = await requestJson('/api/auth/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(deletedRes.status, 401);

    mock.restoreAll();

    mock.method(User, 'findById', async () => ({
      _id: userId,
      name: 'Inactive Donor',
      email: 'donor@example.com',
      role: 'DONOR',
      isActive: false,
    }));
    const inactiveRes = await requestJson('/api/auth/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(inactiveRes.status, 401);
  });
});

describe('authorizeRoles middleware & existing health route', () => {
  test('authorizeRoles enforces role permissions (401 unauthenticated, 403 wrong role, 200 allowed)', async () => {
    const testApp = express();
    testApp.get('/unauthenticated', authorizeRolesFn('ADMIN'), (_req: Request, res: Response) => {
      res.status(200).json({ success: true });
    });
    testApp.get(
      '/donor-blocked',
      (req, _res, next) => {
        req.user = { id: new Types.ObjectId().toString(), role: 'DONOR' };
        next();
      },
      authorizeRolesFn('ADMIN'),
      (_req, res) => {
        res.status(200).json({ success: true });
      }
    );
    testApp.get(
      '/admin-allowed',
      (req, _res, next) => {
        req.user = { id: new Types.ObjectId().toString(), role: 'ADMIN' };
        next();
      },
      authorizeRolesFn('ADMIN'),
      (_req, res) => {
        res.status(200).json({ success: true });
      }
    );
    testApp.use(errorHandlerFn);

    const rbacServer = await new Promise<http.Server>((resolve) => {
      const srv = testApp.listen(0, () => resolve(srv));
    });
    const addr = rbacServer.address();
    assert.ok(addr && typeof addr === 'object');
    const rbacUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const r1 = await fetch(`${rbacUrl}/unauthenticated`);
      assert.equal(r1.status, 401);

      const r2 = await fetch(`${rbacUrl}/donor-blocked`);
      assert.equal(r2.status, 403);

      const r3 = await fetch(`${rbacUrl}/admin-allowed`);
      assert.equal(r3.status, 200);
    } finally {
      await new Promise<void>((resolve, reject) => {
        rbacServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  test('GET /api/health remains mounted and intact', async () => {
    const { status, body } = await requestJson('/api/health', { method: 'GET' });
    assert.equal(status, 503);
    assert.equal(body.database, 'Disconnected');
    assert.equal(typeof body.timestamp, 'string');
  });
});

describe('authenticate middleware DB active-user & current-role enforcement', () => {
  async function withProtectedTestServer(
    allowedRole: UserRole,
    run: (url: string) => Promise<void>
  ): Promise<void> {
    const testApp = express();
    testApp.get(
      '/protected',
      authenticateFn,
      authorizeRolesFn(allowedRole),
      (req, res) => {
        res.status(200).json({ success: true, data: { user: req.user } });
      }
    );
    testApp.use(errorHandlerFn);

    const srv = await new Promise<http.Server>((resolve) => {
      const s = testApp.listen(0, () => resolve(s));
    });
    const addr = srv.address();
    assert.ok(addr && typeof addr === 'object');
    try {
      await run(`http://127.0.0.1:${addr.port}`);
    } finally {
      await new Promise<void>((resolve, reject) => {
        srv.close((err) => (err ? reject(err) : resolve()));
      });
    }
  }

  test('passes existing active user using select(role isActive)', async () => {
    const userId = new Types.ObjectId();
    const token = jwt.sign({ role: 'DONOR' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: '1d',
    });
    let selectedFields = '';

    mock.method(User, 'findById', () => ({
      select: async (fields: string) => {
        selectedFields = fields;
        return { id: userId.toString(), role: 'DONOR' as UserRole, isActive: true };
      },
    }));

    await withProtectedTestServer('DONOR', async (url) => {
      const res = await fetch(`${url}/protected`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = (await res.json()) as ApiResponse<{ user: { id: string; role: UserRole } }>;
      assert.equal(res.status, 200);
      assert.equal(selectedFields, 'role isActive emailVerified');
      assert.deepEqual(body.data?.user, { id: userId.toString(), role: 'DONOR' });
    });
  });

  test('rejects deleted and inactive users with HTTP 401', async () => {
    const userId = new Types.ObjectId();
    const token = jwt.sign({ role: 'ADMIN' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: '1d',
    });

    await withProtectedTestServer('ADMIN', async (url) => {
      mock.method(User, 'findById', () => ({
        select: async () => null,
      }));
      const deletedRes = await fetch(`${url}/protected`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(deletedRes.status, 401);

      mock.restoreAll();

      mock.method(User, 'findById', () => ({
        select: async () => ({ id: userId.toString(), role: 'ADMIN' as UserRole, isActive: false }),
      }));
      const inactiveRes = await fetch(`${url}/protected`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(inactiveRes.status, 401);
    });
  });

  test('uses current database role rather than stale JWT claim for authorization', async () => {
    const userId = new Types.ObjectId();
    // Stale token claims ADMIN, but DB role was downgraded to DONOR
    const downgradedToken = jwt.sign({ role: 'ADMIN' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: '1d',
    });
    // Stale token claims DONOR, but DB role was upgraded to ADMIN
    const upgradedToken = jwt.sign({ role: 'DONOR' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: '1d',
    });

    await withProtectedTestServer('ADMIN', async (url) => {
      mock.method(User, 'findById', () => ({
        select: async () => ({ id: userId.toString(), role: 'DONOR' as UserRole, isActive: true }),
      }));
      const downgradedRes = await fetch(`${url}/protected`, {
        headers: { Authorization: `Bearer ${downgradedToken}` },
      });
      assert.equal(downgradedRes.status, 403);

      mock.restoreAll();

      mock.method(User, 'findById', () => ({
        select: async () => ({ id: userId.toString(), role: 'ADMIN' as UserRole, isActive: true }),
      }));
      const upgradedRes = await fetch(`${url}/protected`, {
        headers: { Authorization: `Bearer ${upgradedToken}` },
      });
      assert.equal(upgradedRes.status, 200);
    });
  });

  test('still rejects invalid and expired tokens with HTTP 401 without trusting claims', async () => {
    const userId = new Types.ObjectId();
    const invalidToken = jwt.sign({ role: 'ADMIN' }, 'wrong-secret-key-at-least-32-characters', {
      subject: userId.toString(),
    });
    const expiredToken = jwt.sign({ role: 'ADMIN' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: -5,
    });

    await withProtectedTestServer('ADMIN', async (url) => {
      const rInvalid = await fetch(`${url}/protected`, {
        headers: { Authorization: `Bearer ${invalidToken}` },
      });
      assert.equal(rInvalid.status, 401);

      const rExpired = await fetch(`${url}/protected`, {
        headers: { Authorization: `Bearer ${expiredToken}` },
      });
      assert.equal(rExpired.status, 401);
    });
  });
});

describe('POST /api/auth/google & Google compatibility', () => {
  function validGooglePayload(overrides: Record<string, unknown> = {}) {
    return {
      aud: googleClientId,
      iss: 'https://accounts.google.com',
      exp: Math.floor(Date.now() / 1000) + 3600,
      sub: 'google-sub-123456',
      email: 'Google.Donor@Example.COM',
      email_verified: true,
      name: 'Google Donor',
      ...overrides,
    };
  }

  test('logs in an existing OTP-verified active Google user with HTTP 200 and HRIDAYA JWT', async () => {
    const userId = new Types.ObjectId();

    mock.method(googleOAuthClient, 'verifyIdToken', async () => validGooglePayload());
    mock.method(User, 'findOne', async (query: Record<string, unknown>) => {
      assert.equal(query.googleId, 'google-sub-123456');
      return {
        _id: userId,
        name: 'Google Donor',
        email: 'google.donor@example.com',
        role: 'DONOR' as UserRole,
        authProvider: 'GOOGLE',
        googleId: 'google-sub-123456',
        isActive: true,
        emailVerified: true,
        emailOtpVerified: true,
      };
    });
    const createMock = mock.method(User, 'create', async () => {
      throw new Error('Should not create duplicate user');
    });

    const { status, body } = await requestJson<{
      user: { id: string; name: string; email: string; role: string; emailVerified?: boolean };
      requiresEmailVerification?: boolean;
      token?: string;
    }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: 'valid-google-id-token' }),
    });

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data?.requiresEmailVerification, false);
    assert.deepEqual(body.data?.user, {
      id: userId.toString(),
      name: 'Google Donor',
      email: 'google.donor@example.com',
      role: 'DONOR',
      emailVerified: true,
    });
    assert.equal('passwordHash' in (body.data?.user ?? {}), false);
    assert.ok(body.data?.token);
    assert.equal(createMock.mock.callCount(), 0);

    const decoded = jwt.verify(body.data.token, jwtSecret) as jwt.JwtPayload;
    assert.equal(decoded.sub, userId.toString());
    assert.equal(decoded.role, 'DONOR');
  });

  test('requires HRIDAYA OTP verification for existing Google account not yet OTP-verified and blocks /api/auth/me with pending token', async () => {
    const userId = new Types.ObjectId();
    let capturedEmailText = '';

    mock.method(googleOAuthClient, 'verifyIdToken', async () => validGooglePayload());
    mock.method(User, 'findOne', async () => ({
      _id: userId,
      name: 'Legacy Google Donor',
      email: 'google.donor@example.com',
      role: 'DONOR' as UserRole,
      authProvider: 'GOOGLE',
      googleId: 'google-sub-123456',
      isActive: true,
      emailVerified: true,
      emailOtpVerified: undefined,
    }));
    mock.method(User, 'findByIdAndUpdate', async () => null);
    mock.method(emailDeliveryStore, 'sendEmail', async (payload) => {
      capturedEmailText = payload.text;
      return { delivered: true, provider: 'dev-log' as const };
    });

    const { status, body } = await requestJson<{
      user: { id: string; email: string; emailVerified?: boolean };
      requiresEmailVerification?: boolean;
      verificationToken?: string;
      token?: string;
    }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: 'valid-google-id-token' }),
    });

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data?.requiresEmailVerification, true);
    assert.equal(body.data?.user.emailVerified, false);
    assert.equal('token' in (body.data ?? {}), false);
    assert.ok(body.data?.verificationToken);
    assert.match(capturedEmailText, /\b\d{6}\b/);

    // Restricted verificationToken MUST NOT authorize dashboard / /api/auth/me routes
    const meRes = await requestJson('/api/auth/me', {
      headers: { Authorization: `Bearer ${body.data.verificationToken}` },
    });
    assert.equal(meRes.status, 401);
  });

  test('creates new Google user unverified until HRIDAYA OTP succeeds, then issues application JWT', async () => {
    const generatedId = new Types.ObjectId();
    let capturedDoc: Record<string, unknown> | undefined;
    let capturedOtp = '';
    let storedRecord: Record<string, unknown> | null = null;
    let verifiedNow = false;

    mock.method(googleOAuthClient, 'verifyIdToken', async () => validGooglePayload());
    mock.method(User, 'findOne', async () => null);
    mock.method(User, 'create', async (doc: Record<string, unknown>) => {
      capturedDoc = doc;
      return {
        _id: generatedId,
        name: doc.name,
        email: doc.email,
        phone: doc.phone,
        role: doc.role,
        authProvider: doc.authProvider,
        googleId: doc.googleId,
        isActive: true,
        emailVerified: doc.emailVerified,
        emailOtpVerified: doc.emailOtpVerified,
      };
    });
    mock.method(emailVerificationStore, 'upsertVerificationRecord', async (params) => {
      storedRecord = {
        _id: new Types.ObjectId(),
        userId: generatedId,
        email: params.email,
        otpHash: params.otpHash,
        tokenHash: params.tokenHash,
        expiresAt: params.expiresAt,
        usedAt: null,
        attemptCount: 0,
        lastSentAt: params.now,
        sendWindowStart: params.sendWindowStart,
        sendCountInWindow: params.sendCountInWindow,
      };
    });
    mock.method(emailDeliveryStore, 'sendEmail', async (payload) => {
      const m = payload.text.match(/\b(\d{6})\b/);
      capturedOtp = m ? m[1] : '';
      return { delivered: true, provider: 'dev-log' as const };
    });

    const { status, body } = await requestJson<{
      user: { id: string; name: string; email: string; role: string; emailVerified?: boolean };
      requiresEmailVerification?: boolean;
      verificationToken?: string;
      token?: string;
    }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({
        credential: 'valid-google-id-token',
        phone: '9876543210',
        role: 'DONOR',
        email: 'spoofed@evil.com',
        name: 'Spoofed Name',
      }),
    });

    assert.equal(status, 201);
    assert.equal(body.success, true);
    assert.equal(body.data?.user.email, 'google.donor@example.com');
    assert.equal(body.data?.user.name, 'Google Donor');
    assert.equal(body.data?.user.emailVerified, false);
    assert.equal(body.data?.requiresEmailVerification, true);
    assert.equal('token' in (body.data ?? {}), false);
    assert.ok(body.data?.verificationToken);
    assert.ok(capturedOtp);

    assert.ok(capturedDoc);
    assert.equal(capturedDoc.authProvider, 'GOOGLE');
    assert.equal(capturedDoc.googleId, 'google-sub-123456');
    assert.equal(capturedDoc.email, 'google.donor@example.com');
    assert.equal(capturedDoc.name, 'Google Donor');
    assert.equal(capturedDoc.emailVerified, false);
    assert.equal(capturedDoc.emailOtpVerified, false);
    assert.equal('passwordHash' in capturedDoc, false);

    // Complete HRIDAYA OTP verification using Google-verified email + verificationToken
    mock.method(emailVerificationStore, 'findByEmail', async () =>
      storedRecord as unknown as ReturnType<typeof emailVerificationStore.findByEmail> extends Promise<infer R> ? R : never
    );
    mock.method(User, 'findById', async () => ({
      _id: generatedId,
      name: 'Google Donor',
      email: 'google.donor@example.com',
      role: 'DONOR' as UserRole,
      authProvider: 'GOOGLE',
      isActive: true,
      emailVerified: verifiedNow,
      emailOtpVerified: verifiedNow,
    }));
    mock.method(emailVerificationStore, 'consumeVerificationRecord', async () => {
      verifiedNow = true;
      return true;
    });

    const verifyRes = await requestJson<{
      user: { emailVerified: boolean };
      token?: string;
    }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({
        email: 'google.donor@example.com',
        otp: capturedOtp,
        verificationToken: body.data.verificationToken,
      }),
    });

    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data?.user.emailVerified, true);
    assert.ok(verifyRes.body.data?.token);
    const sessionClaims = jwt.verify(verifyRes.body.data.token, jwtSecret) as jwt.JwtPayload;
    assert.equal(sessionClaims.sub, generatedId.toString());
    assert.equal(sessionClaims.purpose, undefined);
  });

  test('rejects missing credential with HTTP 400', async () => {
    const { status, body } = await requestJson('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    assert.equal(status, 400);
    assert.equal(body.success, false);
  });

  test('rejects invalid, expired, wrong-audience, wrong-issuer, missing-sub, missing-email, and unverified-email tokens with HTTP 401', async () => {
    // 1. Invalid token (verifyIdToken throws)
    mock.method(googleOAuthClient, 'verifyIdToken', async () => {
      throw new Error('Invalid token signature');
    });
    const invalidRes = await requestJson('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: 'bad-token' }),
    });
    assert.equal(invalidRes.status, 401);
    mock.restoreAll();

    const invalidPayloadCases: Array<{ label: string; overrides: Record<string, unknown> }> = [
      { label: 'expired token', overrides: { exp: Math.floor(Date.now() / 1000) - 60 } },
      { label: 'wrong audience', overrides: { aud: 'other-client-id' } },
      { label: 'wrong issuer', overrides: { iss: 'https://evil.example.com' } },
      { label: 'missing subject', overrides: { sub: '' } },
      { label: 'missing email', overrides: { email: '' } },
      { label: 'unverified email', overrides: { email_verified: false } },
    ];

    for (const c of invalidPayloadCases) {
      mock.method(googleOAuthClient, 'verifyIdToken', async () =>
        validGooglePayload(c.overrides)
      );
      const res = await requestJson('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential: 'token' }),
      });
      assert.equal(res.status, 401, `Expected 401 for ${c.label}`);
      assert.equal(res.body.success, false);
      mock.restoreAll();
    }
  });

  test('rejects inactive Google account with HTTP 401', async () => {
    mock.method(googleOAuthClient, 'verifyIdToken', async () => validGooglePayload());
    mock.method(User, 'findOne', async () => ({
      _id: new Types.ObjectId(),
      name: 'Inactive Google User',
      email: 'google.donor@example.com',
      role: 'DONOR',
      authProvider: 'GOOGLE',
      googleId: 'google-sub-123456',
      isActive: false,
    }));

    const { status, body } = await requestJson('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: 'valid-token' }),
    });

    assert.equal(status, 401);
    assert.equal(body.success, false);
  });

  test('returns HTTP 409 ACCOUNT_LINK_REQUIRED when Google email matches existing LOCAL or legacy user', async () => {
    for (const authProvider of ['LOCAL', undefined]) {
      mock.method(googleOAuthClient, 'verifyIdToken', async () => validGooglePayload());
      mock.method(User, 'findOne', async (query: Record<string, unknown>) => {
        if (query.googleId) return null;
        return {
          _id: new Types.ObjectId(),
          name: 'Local User',
          email: 'google.donor@example.com',
          role: 'DONOR',
          ...(authProvider ? { authProvider } : {}),
          isActive: true,
        };
      });

      const { status, body } = await requestJson('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({
          credential: 'valid-token',
          phone: '9876543210',
          role: 'DONOR',
        }),
      });

      assert.equal(status, 409);
      assert.equal(body.success, false);
      assert.equal(body.code, 'ACCOUNT_LINK_REQUIRED');
      mock.restoreAll();
    }
  });

  test('requires role for new Google users while allowing optional phone (HTTP 400 vs 201)', async () => {
    const newId = new Types.ObjectId();
    mock.method(googleOAuthClient, 'verifyIdToken', async () => validGooglePayload());
    mock.method(User, 'findOne', async () => null);
    mock.method(emailDeliveryStore, 'sendEmail', async () => ({
      delivered: true,
      provider: 'dev-log' as const,
    }));
    mock.method(User, 'create', async (doc: Record<string, unknown>) => ({
      _id: newId,
      name: doc.name,
      email: doc.email,
      role: doc.role,
      authProvider: doc.authProvider,
      googleId: doc.googleId,
      isActive: true,
      emailVerified: doc.emailVerified,
    }));

    // Missing role -> 400 REGISTRATION_DETAILS_REQUIRED
    const missingRoleRes = await requestJson('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: 'valid-token' }),
    });
    assert.equal(missingRoleRes.status, 400);
    assert.equal(missingRoleRes.body.code, 'REGISTRATION_DETAILS_REQUIRED');

    // Role without phone -> 201
    const withoutPhoneRes = await requestJson<{ user: { role: string } }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: 'valid-token', role: 'DONOR' }),
    });
    assert.equal(withoutPhoneRes.status, 201);
    assert.equal(withoutPhoneRes.body.data?.user.role, 'DONOR');
  });

  test('rejects invalid phone, invalid role, ADMIN, and VERIFICATION_OFFICER on Google registration', async () => {
    const createMock = mock.method(User, 'create', async () => {
      throw new Error('Should not be called');
    });

    const badCases = [
      { credential: 'valid-token', phone: '12345', role: 'DONOR' },
      { credential: 'valid-token', phone: '9876543210', role: 'SUPERUSER' },
      { credential: 'valid-token', phone: '9876543210', role: 'ADMIN' },
      { credential: 'valid-token', phone: '9876543210', role: 'VERIFICATION_OFFICER' },
    ];

    for (const payload of badCases) {
      const { status, body } = await requestJson('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      assert.equal(status, 400);
      assert.equal(body.success, false);
    }

    assert.equal(createMock.mock.callCount(), 0);
  });

  test('handles concurrent E11000 duplicate-key race during Google registration as HTTP 409', async () => {
    mock.method(googleOAuthClient, 'verifyIdToken', async () => validGooglePayload());
    let emailLookupCount = 0;
    mock.method(User, 'findOne', async (query: Record<string, unknown>) => {
      if (query.googleId) return null;
      emailLookupCount += 1;
      if (emailLookupCount === 1) return null;
      return {
        _id: new Types.ObjectId(),
        email: 'google.donor@example.com',
        authProvider: 'LOCAL',
      };
    });
    mock.method(User, 'create', async () => {
      throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    });

    const { status, body } = await requestJson('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({
        credential: 'valid-token',
        phone: '9876543210',
        role: 'DONOR',
      }),
    });

    assert.equal(status, 409);
    assert.equal(body.code, 'ACCOUNT_LINK_REQUIRED');
  });

  test('returns HTTP 503 when GOOGLE_CLIENT_ID is not configured', async () => {
    const previous = envConfig.GOOGLE_CLIENT_ID;
    envConfig.GOOGLE_CLIENT_ID = undefined;

    try {
      const { status, body } = await requestJson('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential: 'valid-token' }),
      });
      assert.equal(status, 503);
      assert.equal(body.success, false);
    } finally {
      envConfig.GOOGLE_CLIENT_ID = previous;
    }
  });

  test('Google-only account attempting local password login returns generic HTTP 401 without 500', async () => {
    mock.method(User, 'findOne', () => ({
      select: async () => ({
        _id: new Types.ObjectId(),
        name: 'Google Donor',
        email: 'google.donor@example.com',
        role: 'DONOR',
        authProvider: 'GOOGLE',
        googleId: 'google-sub-123456',
        isActive: true,
        passwordHash: undefined,
      }),
    }));

    const { status, body } = await requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'google.donor@example.com',
        password: 'AnyPassword123',
      }),
    });

    assert.equal(status, 401);
    assert.equal(body.success, false);
    assert.equal(body.message, 'Invalid email or password');
  });

  test('legacy LOCAL user without authProvider field can still sign in with password', async () => {
    const userId = new Types.ObjectId();
    const passwordHash = await bcrypt.hash('StrongPass123', 10);

    mock.method(User, 'findOne', () => ({
      select: async () => ({
        _id: userId,
        name: 'Legacy Donor',
        email: 'legacy@example.com',
        role: 'DONOR' as UserRole,
        isActive: true,
        passwordHash,
      }),
    }));

    const { status, body } = await requestJson<{
      user: { id: string; email: string };
      token: string;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'legacy@example.com',
        password: 'StrongPass123',
      }),
    });

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data?.user.email, 'legacy@example.com');
    assert.ok(body.data?.token);
  });

  test('allows public registration without phone number and requests email verification', async () => {
    const userId = new Types.ObjectId();
    let capturedEmailPayload: { to: string; text: string } | null = null;

    mock.method(User, 'findOne', async () => null);
    mock.method(User, 'create', async (doc: Record<string, unknown>) => ({
      _id: userId,
      name: doc.name,
      email: doc.email,
      role: doc.role,
      isActive: true,
      emailVerified: doc.emailVerified,
    }));
    mock.method(emailDeliveryStore, 'sendEmail', async (payload) => {
      capturedEmailPayload = { to: payload.to, text: payload.text };
      return { delivered: true, provider: 'dev-log' as const };
    });

    const { status, body } = await requestJson<{
      user: { id: string; email: string; emailVerified?: boolean; phone?: string };
      requiresEmailVerification?: boolean;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'No Phone Donor',
        email: 'nophone@example.com',
        password: 'StrongPassword123!',
        role: 'DONOR',
      }),
    });

    assert.equal(status, 201);
    assert.equal(body.success, true);
    assert.equal(body.data?.requiresEmailVerification, true);
    assert.equal(body.data?.user.email, 'nophone@example.com');
    assert.equal(body.data?.user.emailVerified, false);
    assert.equal('phone' in (body.data?.user ?? {}), false);
    assert.ok(capturedEmailPayload);
    assert.equal((capturedEmailPayload as { to: string }).to, 'nophone@example.com');
    assert.match((capturedEmailPayload as { text: string }).text, /\b\d{6}\b/);
  });

  test('blocks login with HTTP 403 EMAIL_NOT_VERIFIED when emailVerified is explicitly false', async () => {
    const passwordHash = await bcrypt.hash('StrongPass123', 10);

    mock.method(User, 'findOne', () => ({
      select: async () => ({
        _id: new Types.ObjectId(),
        name: 'Unverified Donor',
        email: 'unverified@example.com',
        role: 'DONOR' as UserRole,
        isActive: true,
        emailVerified: false,
        passwordHash,
      }),
    }));

    const { status, body } = await requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'unverified@example.com',
        password: 'StrongPass123',
      }),
    });

    assert.equal(status, 403);
    assert.equal(body.success, false);
    assert.equal(body.code, 'EMAIL_NOT_VERIFIED');
  });

  test('verifies OTP challenge, prevents reuse, and enforces resend cooldown rate limit', async () => {
    const userId = new Types.ObjectId();
    const rawOtp = '482913';
    const otpHash = crypto
      .createHmac('sha256', env.JWT_SECRET)
      .update(`email-verification:otp:${rawOtp}`)
      .digest('hex');

    let markedUsed = false;
    let markedVerified = false;
    const fakeRecord = {
      _id: new Types.ObjectId(),
      userId,
      email: 'verifyme@example.com',
      otpHash,
      tokenHash: 'unused-token-hash',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      usedAt: null as Date | null,
      attemptCount: 0,
      lastSentAt: new Date(),
      sendWindowStart: new Date(),
      sendCountInWindow: 1,
    };

    const mockUser = {
      _id: userId,
      name: 'Verify Me',
      email: 'verifyme@example.com',
      role: 'DONOR' as UserRole,
      isActive: true,
      emailVerified: false,
    };

    mock.method(User, 'findById', async () => ({
      ...mockUser,
      emailVerified: markedVerified,
    }));
    mock.method(User, 'findOne', async () => ({
      ...mockUser,
      emailVerified: markedVerified,
    }));
    mock.method(emailVerificationStore, 'findByEmail', async () =>
      markedUsed ? { ...fakeRecord, usedAt: new Date() } : fakeRecord
    );
    mock.method(emailVerificationStore, 'findByUserId', async () =>
      markedUsed ? { ...fakeRecord, usedAt: new Date() } : fakeRecord
    );
    mock.method(emailVerificationStore, 'consumeVerificationRecord', async () => {
      if (markedUsed) return false;
      markedUsed = true;
      markedVerified = true;
      return true;
    });

    // Wrong OTP increments attempts
    const badRes = await requestJson('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email: 'verifyme@example.com', otp: '000000' }),
    });
    assert.equal(badRes.status, 400);

    // Rate limit rapid resend within cooldown
    const resendRes = await requestJson('/api/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email: 'verifyme@example.com' }),
    });
    assert.equal(resendRes.status, 429);

    // Valid OTP verifies account cleanly without issuing premature JWT
    const okRes = await requestJson<{ user: { emailVerified: boolean } }>(
      '/api/auth/verify-email',
      {
        method: 'POST',
        body: JSON.stringify({ email: 'verifyme@example.com', otp: rawOtp }),
      }
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.data?.user.emailVerified, true);

    // Reuse attempt fails
    const reuseRes = await requestJson('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email: 'verifyme@example.com', otp: rawOtp }),
    });
    assert.equal(reuseRes.status, 400);
  });

  test('Special Occasions schema rejects retired Cake Cutting option and accepts valid activities', () => {
    const valid = createOccasionSchema.safeParse({
      institutionId: new Types.ObjectId().toString(),
      occasionCategory: 'BIRTHDAY',
      title: 'Community Lunch Celebration',
      occasionDate: '2026-12-25',
      proposedActivities: ['Games / Fun Activities', 'Meal & Refreshment Sharing'],
    });
    assert.equal(valid.success, true);

    const rejected = createOccasionSchema.safeParse({
      institutionId: new Types.ObjectId().toString(),
      occasionCategory: 'BIRTHDAY',
      title: 'Birthday Celebration',
      occasionDate: '2026-12-25',
      proposedActivities: ['Cake Cutting', 'Games / Fun Activities'],
    });
    assert.equal(rejected.success, false);
  });

  test('blocks protected API routes when JWT user has emailVerified set to false', async () => {
    const userId = new Types.ObjectId();
    const token = jwt.sign({ role: 'DONOR' }, jwtSecret, {
      subject: userId.toString(),
      expiresIn: '1h',
    });

    mock.method(User, 'findById', () => ({
      select: async () => ({
        _id: userId,
        id: userId.toString(),
        role: 'DONOR' as UserRole,
        isActive: true,
        emailVerified: false,
      }),
    }));

    const { status, body } = await requestJson('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(status, 403);
    assert.equal(body.success, false);
    assert.equal(body.code, 'EMAIL_NOT_VERIFIED');
  });
});
