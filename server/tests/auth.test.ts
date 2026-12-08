import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { User, UserRole } from '../src/models/user.model';

dotenv.config();

// Provide safe test defaults when running offline without a populated .env
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';

interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  errors?: Array<{ field: string; message: string }>;
  database?: string;
  timestamp?: string;
}

let server: http.Server;
let baseUrl: string;
let jwtSecret: string;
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
  const { authorizeRoles } = await import('../src/middleware/auth.middleware');
  const { errorHandler } = await import('../src/middleware/error.middleware');

  jwtSecret = env.JWT_SECRET;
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
      };
    });

    const { status, body } = await requestJson<{
      user: { id: string; name: string; email: string; role: string };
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
    assert.equal(body.message, 'Registration successful');
    assert.deepEqual(body.data?.user, {
      id: generatedId.toString(),
      name: 'Test Donor',
      email: 'donor@example.com',
      role: 'DONOR',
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
