import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import bcrypt from 'bcryptjs';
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
import { FieldOfficerProfile } from '../src/models/fieldOfficerProfile.model';
import { User } from '../src/models/user.model';

const app = createApp();

async function postMultipart(urlPath: string, formData: FormData) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  try {
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    return { status: res.status, data };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

async function postJson(urlPath: string, body: unknown) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  try {
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return { status: res.status, data };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function buildValidFresherFormData(overrides?: Record<string, string>): FormData {
  const fd = new FormData();
  const fields: Record<string, string> = {
    fullName: 'Aarav Rao',
    dateOfBirth: '1996-05-14',
    email: 'aarav.officer@example.com',
    phone: '9876543210',
    houseAndStreet: '12-4-56 MG Road',
    city: 'Visakhapatnam',
    district: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    pinCode: '530001',
    password: 'Password@123',
    confirmPassword: 'Password@123',
    highestQualification: 'MSW',
    institutionName: 'Andhra University',
    passingYear: '2020',
    experienceType: 'FRESHER',
    totalYears: '0',
    ...overrides,
  };

  for (const [k, v] of Object.entries(fields)) {
    fd.append(k, v);
  }

  const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'utf8');
  fd.append(
    'qualificationCertificate',
    new Blob([pdfBytes], { type: 'application/pdf' }),
    'degree.pdf'
  );
  return fd;
}

test('POST /api/field-officer/auth/register rejects mismatched confirmPassword', async () => {
  const fd = buildValidFresherFormData({ confirmPassword: 'Different@123' });
  const res = await postMultipart('/api/field-officer/auth/register', fd);
  assert.equal(res.status, 400);
  assert.equal(res.data.success, false);
});

test('POST /api/field-officer/auth/register rejects invalid PDF magic bytes', async () => {
  const fd = new FormData();
  fd.append('fullName', 'Aarav Rao');
  fd.append('dateOfBirth', '1996-05-14');
  fd.append('email', 'badfile@example.com');
  fd.append('phone', '9876543210');
  fd.append('houseAndStreet', '12-4-56 MG Road');
  fd.append('city', 'Visakhapatnam');
  fd.append('district', 'Visakhapatnam');
  fd.append('state', 'Andhra Pradesh');
  fd.append('pinCode', '530001');
  fd.append('password', 'Password@123');
  fd.append('confirmPassword', 'Password@123');
  fd.append('highestQualification', 'MSW');
  fd.append('institutionName', 'Andhra University');
  fd.append('passingYear', '2020');
  fd.append('experienceType', 'FRESHER');
  fd.append(
    'qualificationCertificate',
    new Blob([Buffer.from('NOT_A_REAL_PDF')], { type: 'application/pdf' }),
    'fake.pdf'
  );

  const origFindOne = User.findOne;
  (User as unknown as { findOne: unknown }).findOne = async () => null;
  try {
    const res = await postMultipart('/api/field-officer/auth/register', fd);
    assert.equal(res.status, 400);
    assert.match(res.data.message, /does not match/i);
  } finally {
    (User as unknown as { findOne: unknown }).findOne = origFindOne;
  }
});

test('POST /api/field-officer/auth/register rejects duplicate email with 409', async () => {
  const origFindOne = User.findOne;
  (User as unknown as { findOne: unknown }).findOne = async () => ({
    _id: new Types.ObjectId(),
  });
  try {
    const fd = buildValidFresherFormData();
    const res = await postMultipart('/api/field-officer/auth/register', fd);
    assert.equal(res.status, 409);
    assert.equal(res.data.success, false);
  } finally {
    (User as unknown as { findOne: unknown }).findOne = origFindOne;
  }
});

test('POST /api/field-officer/auth/register registers fresher, hashes password, forces VERIFICATION_OFFICER, and allows login', async () => {
  const origUserFindOne = User.findOne;
  const origUserCreate = User.create;
  const origProfileCreate = FieldOfficerProfile.create;

  let savedUserRecord: Record<string, unknown> | null = null;
  let savedProfileRecord: Record<string, unknown> | null = null;
  const createdUserId = new Types.ObjectId();

  (User as unknown as { findOne: unknown }).findOne = (query: { email?: string }) => {
    if (savedUserRecord && query?.email === savedUserRecord.email) {
      return {
        select: async () => savedUserRecord,
      };
    }
    return null;
  };

  (User as unknown as { create: unknown }).create = async (doc: Record<string, unknown>) => {
    savedUserRecord = {
      _id: createdUserId,
      ...doc,
    };
    return savedUserRecord;
  };

  (FieldOfficerProfile as unknown as { create: unknown }).create = async (
    doc: Record<string, unknown>
  ) => {
    savedProfileRecord = {
      _id: new Types.ObjectId(),
      createdAt: new Date(),
      ...doc,
    };
    return savedProfileRecord;
  };

  try {
    const fd = buildValidFresherFormData({ role: 'ADMIN' });
    const regRes = await postMultipart('/api/field-officer/auth/register', fd);

    assert.equal(regRes.status, 201);
    assert.equal(regRes.data.success, true);
    assert.equal(regRes.data.data.token, undefined);
    assert.equal(regRes.data.data.user.role, 'VERIFICATION_OFFICER');
    assert.equal(regRes.data.data.user.passwordHash, undefined);
    assert.equal(regRes.data.data.profile.qualificationCertificateDocument, undefined);
    assert.ok(regRes.data.data.profile.qualificationCertificateDocumentId);

    assert.ok(savedUserRecord);
    assert.equal(savedUserRecord.role, 'VERIFICATION_OFFICER');
    assert.equal(savedUserRecord.isActive, true);
    assert.notEqual(savedUserRecord.passwordHash, 'Password@123');
    assert.equal(
      await bcrypt.compare('Password@123', String(savedUserRecord.passwordHash)),
      true
    );

    assert.ok(savedProfileRecord);
    const qualDoc = savedProfileRecord.qualificationCertificateDocument as {
      storageKey: string;
    };
    const storedPath = path.resolve(env.UPLOAD_DIR, qualDoc.storageKey);
    const stat = await fs.stat(storedPath);
    assert.ok(stat.size > 0);
    await fs.unlink(storedPath).catch(() => undefined);

    const loginRes = await postJson('/api/auth/login', {
      email: 'aarav.officer@example.com',
      password: 'Password@123',
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.data.user.role, 'VERIFICATION_OFFICER');
    assert.ok(loginRes.data.data.token);
  } finally {
    (User as unknown as { findOne: unknown }).findOne = origUserFindOne;
    (User as unknown as { create: unknown }).create = origUserCreate;
    (FieldOfficerProfile as unknown as { create: unknown }).create = origProfileCreate;
  }
});
