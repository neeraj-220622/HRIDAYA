import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import {
  contributionStore,
  type NeedCapacityRecord,
  type StoredContributionDoc,
} from '../../src/features/institution/i-contribution.service';
import { InstitutionDocumentModel } from '../../src/features/institution/i-institution-document.model';
import { NeedModel } from '../../src/features/institution/i-need.model';
import { Institution } from '../../src/models/institution.model';
import { User, UserRole } from '../../src/models/user.model';
import { Notification } from '../../src/features/notifications/notification.model';
import { SpecialOccasionRequest } from '../../src/features/donor/d-occasion.model';

dotenv.config();

// Safe offline defaults and isolated temporary private storage directory for tests
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';

let tempStorageDir = '';

interface ApiResponse<T = unknown> {
  success: boolean;
  code?: string;
  message: string;
  data?: T;
  errors?: Array<{ field: string; message: string }>;
}

interface DocumentPayload {
  document: {
    id: string;
    category: string;
    originalFileName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
    contentPath: string;
  };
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
    documents: Array<{
      id: string;
      category: string;
      originalFileName: string;
      mimeType: string;
      sizeBytes: number;
      contentPath: string;
    }>;
    declarationAccepted: boolean;
    verificationStatus: string;
    verificationTracking: {
      assignedOfficerName: string | null;
      assignedAt: string | null;
      visitStatus: string;
      appointmentDate: string | null;
      appointmentTime: string | null;
      visitCompletedAt: string | null;
      authorizedVisitNotes: string | null;
      inspectionReportSubmitted: boolean;
      inspectionReportSubmittedAt: string | null;
      decidedAt: string | null;
    };
    rejectionReason: string | null;
    submittedAt: string | null;
    isActive: boolean;
  } | null;
}

const VALID_PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

let server: http.Server;
let baseUrl: string;
let jwtSecret: string;

function signTestJwt(userId: string, role: UserRole): string {
  return jwt.sign({ role }, jwtSecret, { subject: userId, expiresIn: '1h' });
}

function buildUploadedDocsMock(ownerUserId: Types.ObjectId) {
  const doc1 = new Types.ObjectId();
  const doc2 = new Types.ObjectId();
  const doc3 = new Types.ObjectId();

  return {
    ids: [doc1.toString(), doc2.toString(), doc3.toString()],
    docs: [
      {
        _id: doc1,
        ownerUserId,
        category: 'REGISTRATION_CERTIFICATE' as const,
        originalFileName: 'reg-certificate.pdf',
        mimeType: 'application/pdf' as const,
        sizeBytes: 24576,
        createdAt: new Date('2026-12-09T05:00:00.000Z'),
      },
      {
        _id: doc2,
        ownerUserId,
        category: 'ADDRESS_PROOF' as const,
        originalFileName: 'address-bill.png',
        mimeType: 'image/png' as const,
        sizeBytes: 18432,
        createdAt: new Date('2026-12-09T05:00:00.000Z'),
      },
      {
        _id: doc3,
        ownerUserId,
        category: 'REPRESENTATIVE_AUTHORIZATION' as const,
        originalFileName: 'auth-letter.jpg',
        mimeType: 'image/jpeg' as const,
        sizeBytes: 16384,
        createdAt: new Date('2026-12-09T05:00:00.000Z'),
      },
    ],
  };
}

function buildValidPayload(
  documentIds: string[],
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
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
      country: 'India',
    },
    representativeDesignation: 'Managing Trustee',
    representativeContactPhone: '9845012345',
    documentIds,
    declarationAccepted: true,
    ...overrides,
  };
}

async function requestJson<T = unknown>(
  routePath: string,
  options: RequestInit = {}
): Promise<{ status: number; body: ApiResponse<T> }> {
  const response = await fetch(`${baseUrl}${routePath}`, {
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
  tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hridaya-inst-docs-'));
  process.env.INSTITUTION_PRIVATE_STORAGE_DIR = tempStorageDir;

  const { env } = await import('../../src/config/env');
  const { createApp } = await import('../../src/app');

  jwtSecret = env.JWT_SECRET;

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
  if (tempStorageDir) {
    await fs.rm(tempStorageDir, { recursive: true, force: true });
  }
});

describe('Institution Mongoose schema additions & partial index', () => {
  test('persists onboarding fields and document metadata while preserving backward compatibility', () => {
    const repId = new Types.ObjectId();
    const docId = new Types.ObjectId();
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
      documents: [
        {
          documentId: docId,
          category: 'REGISTRATION_CERTIFICATE',
          originalFileName: 'certificate.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          uploadedAt: new Date(),
        },
      ],
      declarationAccepted: true,
      verificationStatus: 'PENDING',
    });

    assert.equal(doc.validateSync(), undefined);
    assert.equal(doc.registrationNumber, 'REG/MH/2020/9001');
    assert.equal(doc.residentCapacity, 45);
    assert.equal(doc.address.district, 'Pune');
    assert.equal(doc.documents?.length, 1);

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

describe('Institution private multipart document upload, retrieval & removal', () => {
  test('uploads valid PDF to private storage with server-generated filename and returns metadata', async () => {
    const repId = new Types.ObjectId();
    const docId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    let savedStorageKey = '';

    mock.method(User, 'findById', async () => ({
      _id: repId,
      name: 'Priya Nair',
      email: 'priya@ashakiran.org',
      phone: '9845098450',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));
    mock.method(
      InstitutionDocumentModel,
      'create',
      async (doc: Record<string, unknown>) => {
        savedStorageKey = String(doc.storageKey);
        return {
          _id: docId,
          ...doc,
          createdAt: new Date('2026-12-09T06:00:00.000Z'),
        };
      }
    );

    const formData = new FormData();
    formData.append('category', 'REGISTRATION_CERTIFICATE');
    formData.append(
      'file',
      new Blob([VALID_PDF_BYTES], { type: 'application/pdf' }),
      '../secret/official-reg.pdf'
    );

    const response = await fetch(`${baseUrl}/api/institutions/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const body = (await response.json()) as ApiResponse<DocumentPayload>;

    assert.equal(response.status, 201);
    assert.equal(body.success, true);
    assert.equal(body.data?.document.id, docId.toString());
    assert.equal(body.data?.document.category, 'REGISTRATION_CERTIFICATE');
    assert.equal(body.data?.document.originalFileName, 'official-reg.pdf');
    assert.equal(body.data?.document.mimeType, 'application/pdf');
    assert.equal(body.data?.document.sizeBytes, VALID_PDF_BYTES.length);
    assert.equal(
      body.data?.document.contentPath,
      `/api/institutions/documents/${docId.toString()}/content`
    );

    assert.ok(savedStorageKey.endsWith('.pdf'));
    assert.equal(savedStorageKey.includes('official-reg'), false);
    const savedOnDisk = await fs.readFile(path.join(tempStorageDir, savedStorageKey));
    assert.deepEqual(savedOnDisk, VALID_PDF_BYTES);
  });

  test('rejects unsupported file type, spoofed magic bytes, and >5 MB payloads with HTTP 400', async () => {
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

    // 1. Unsupported extension & MIME
    const htmlForm = new FormData();
    htmlForm.append('category', 'ADDRESS_PROOF');
    htmlForm.append(
      'file',
      new Blob(['<html>bad</html>'], { type: 'text/html' }),
      'bill.html'
    );
    const htmlRes = await fetch(`${baseUrl}/api/institutions/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: htmlForm,
    });
    assert.equal(htmlRes.status, 400);

    // 2. Spoofed .pdf containing HTML bytes
    const spoofForm = new FormData();
    spoofForm.append('category', 'ADDRESS_PROOF');
    spoofForm.append(
      'file',
      new Blob(['<script>alert(1)</script>'], { type: 'application/pdf' }),
      'fake.pdf'
    );
    const spoofRes = await fetch(`${baseUrl}/api/institutions/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: spoofForm,
    });
    const spoofBody = (await spoofRes.json()) as ApiResponse;
    assert.equal(spoofRes.status, 400);
    assert.equal(spoofBody.code, 'INVALID_DOCUMENT_SIGNATURE');

    // 3. Oversized >5 MB payload
    const largeBuffer = Buffer.concat([VALID_PNG_BYTES, Buffer.alloc(5 * 1024 * 1024 + 512)]);
    const bigForm = new FormData();
    bigForm.append('category', 'SUPPORTING');
    bigForm.append(
      'file',
      new Blob([largeBuffer], { type: 'image/png' }),
      'huge.png'
    );
    const bigRes = await fetch(`${baseUrl}/api/institutions/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: bigForm,
    });
    assert.equal(bigRes.status, 400);
  });

  test('allows owner to download private document content and denies unauthenticated or other-owner requests', async () => {
    const ownerId = new Types.ObjectId();
    const otherOwnerId = new Types.ObjectId();
    const docId = new Types.ObjectId();
    const storageKey = 'private-owner-preview-test.jpg';
    await fs.writeFile(path.join(tempStorageDir, storageKey), VALID_JPEG_BYTES);

    // Unauthenticated rejected 401
    const unauthRes = await fetch(
      `${baseUrl}/api/institutions/documents/${docId.toString()}/content`
    );
    assert.equal(unauthRes.status, 401);

    // Wrong institution representative rejected 403
    const otherToken = signTestJwt(otherOwnerId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mock.method(User, 'findById', async () => ({
      _id: otherOwnerId,
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));
    mock.method(InstitutionDocumentModel, 'findById', () => ({
      select: async () => ({
        _id: docId,
        ownerUserId: ownerId,
        originalFileName: 'letter.jpg',
        storageKey,
        mimeType: 'image/jpeg',
      }),
    }));

    const forbiddenRes = await fetch(
      `${baseUrl}/api/institutions/documents/${docId.toString()}/content`,
      { headers: { Authorization: `Bearer ${otherToken}` } }
    );
    assert.equal(forbiddenRes.status, 403);
    mock.restoreAll();

    // Actual owner allowed 200 with private cache headers
    const ownerToken = signTestJwt(ownerId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mock.method(User, 'findById', async () => ({
      _id: ownerId,
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));
    mock.method(InstitutionDocumentModel, 'findById', () => ({
      select: async () => ({
        _id: docId,
        ownerUserId: ownerId,
        originalFileName: 'letter.jpg',
        storageKey,
        mimeType: 'image/jpeg',
      }),
    }));

    const okRes = await fetch(
      `${baseUrl}/api/institutions/documents/${docId.toString()}/content`,
      { headers: { Authorization: `Bearer ${ownerToken}` } }
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get('content-type'), 'image/jpeg');
    assert.equal(okRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(okRes.headers.get('x-content-type-options'), 'nosniff');
    const downloaded = Buffer.from(await okRes.arrayBuffer());
    assert.deepEqual(downloaded, VALID_JPEG_BYTES);
  });

  test('deletes unattached uploaded document and removes private disk file', async () => {
    const ownerId = new Types.ObjectId();
    const docId = new Types.ObjectId();
    const storageKey = 'deletable-test-doc.png';
    const diskPath = path.join(tempStorageDir, storageKey);
    await fs.writeFile(diskPath, VALID_PNG_BYTES);

    const token = signTestJwt(ownerId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mock.method(User, 'findById', async () => ({
      _id: ownerId,
      name: 'Priya Nair',
      email: 'priya@ashakiran.org',
      phone: '9845098450',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));
    mock.method(InstitutionDocumentModel, 'findById', () => ({
      select: async () => ({
        _id: docId,
        ownerUserId: ownerId,
        storageKey,
      }),
    }));
    mock.method(InstitutionDocumentModel, 'deleteOne', async () => ({ deletedCount: 1 }));

    const res = await fetch(`${baseUrl}/api/institutions/documents/${docId.toString()}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);

    await assert.rejects(() => fs.stat(diskPath));
  });
});

describe('POST /api/institutions/register (with document verification & declaration)', () => {
  test('submits valid ORPHANAGE application with all 3 uploaded documents and PENDING status', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    const { ids, docs } = buildUploadedDocsMock(repId);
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
    mock.method(InstitutionDocumentModel, 'find', async () => docs);
    mock.method(InstitutionDocumentModel, 'updateMany', async () => ({ modifiedCount: 3 }));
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
        body: JSON.stringify(buildValidPayload(ids)),
      }
    );

    assert.equal(status, 201);
    assert.equal(body.success, true);
    assert.ok(body.data?.institution);

    const institution = body.data.institution;
    assert.equal(institution.id, institutionId.toString());
    assert.equal(institution.verificationStatus, 'PENDING');
    assert.equal(institution.declarationAccepted, true);
    assert.equal(institution.documents.length, 3);
    assert.equal(
      institution.documents[0].contentPath,
      `/api/institutions/documents/${ids[0]}/content`
    );

    assert.ok(capturedCreateDoc);
    assert.equal(capturedCreateDoc.verificationStatus, 'PENDING');
    assert.equal(capturedCreateDoc.declarationAccepted, true);
    assert.equal((capturedCreateDoc.documents as unknown[]).length, 3);
  });

  test('rejects submission if required document categories are missing or unowned', async () => {
    const repId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    const { ids, docs } = buildUploadedDocsMock(repId);

    mock.method(User, 'findById', async () => ({
      _id: repId,
      name: 'Priya Nair',
      email: 'priya@ashakiran.org',
      phone: '9845098450',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));
    mock.method(Institution, 'findOne', async () => null);
    // Simulate missing 3rd category from DB lookup (e.g. owned by another user)
    mock.method(InstitutionDocumentModel, 'find', async () => docs.slice(0, 2));

    const { status, body } = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildValidPayload(ids)),
    });

    assert.equal(status, 400);
    assert.equal(body.success, false);
    assert.equal(body.code, 'INVALID_DOCUMENT_REFERENCES');
  });

  test('rejects submission without declarationAccepted === true with HTTP 400', async () => {
    const repId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    const { ids } = buildUploadedDocsMock(repId);

    mock.method(User, 'findById', async () => ({
      _id: repId,
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));

    const { status, body } = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildValidPayload(ids, { declarationAccepted: false })),
    });

    assert.equal(status, 400);
    assert.equal(body.success, false);
  });

  test('rejects missing required fields and invalid institutionType with HTTP 400', async () => {
    const repId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    const { ids } = buildUploadedDocsMock(repId);

    mock.method(User, 'findById', async () => ({
      _id: repId,
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));

    const missingRes = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: 'Incomplete Home' }),
    });
    assert.equal(missingRes.status, 400);

    const invalidTypeRes = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildValidPayload(ids, { institutionType: 'HOSPITAL' })),
    });
    assert.equal(invalidTypeRes.status, 400);
  });

  test('prevents duplicate active applications and self-approval APPROVED attempts', async () => {
    const repId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    const { ids } = buildUploadedDocsMock(repId);

    mock.method(User, 'findById', async () => ({
      _id: repId,
      name: 'Priya Nair',
      email: 'priya@ashakiran.org',
      phone: '9845098450',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));

    const selfApproveRes = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildValidPayload(ids, { verificationStatus: 'APPROVED' })),
    });
    assert.equal(selfApproveRes.status, 400);

    mock.method(Institution, 'findOne', async () => ({
      _id: new Types.ObjectId(),
      verificationStatus: 'PENDING',
      isActive: true,
    }));

    const dupRes = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildValidPayload(ids)),
    });
    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.body.code, 'DUPLICATE_INSTITUTION_APPLICATION');
  });

  test('initializes unscheduled verificationTracking on submit and rejects client-supplied verificationTracking', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    const { ids, docs } = buildUploadedDocsMock(repId);

    mock.method(User, 'findById', async () => ({
      _id: repId,
      name: 'Priya Nair',
      email: 'priya@ashakiran.org',
      phone: '9845098450',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    }));

    const spoofRes = await requestJson('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(
        buildValidPayload(ids, {
          verificationTracking: {
            visitStatus: 'COMPLETED',
            inspectionReportSubmitted: true,
          },
        })
      ),
    });
    assert.equal(spoofRes.status, 400);

    mock.method(Institution, 'findOne', async () => null);
    mock.method(InstitutionDocumentModel, 'find', async () => docs);
    mock.method(InstitutionDocumentModel, 'updateMany', async () => ({ modifiedCount: 3 }));
    mock.method(Institution, 'create', async (doc: Record<string, unknown>) => ({
      _id: institutionId,
      ...doc,
      createdAt: new Date('2026-12-09T05:00:00.000Z'),
      updatedAt: new Date('2026-12-09T05:00:00.000Z'),
    }));

    const validRes = await requestJson<InstitutionPayload>('/api/institutions/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildValidPayload(ids)),
    });

    assert.equal(validRes.status, 201);
    assert.equal(
      validRes.body.data?.institution?.verificationTracking.visitStatus,
      'NOT_SCHEDULED'
    );
    assert.equal(
      validRes.body.data?.institution?.verificationTracking.assignedOfficerName,
      null
    );
    assert.equal(
      validRes.body.data?.institution?.verificationTracking.inspectionReportSubmitted,
      false
    );
  });
});

describe('GET /api/institutions/me', () => {
  test('returns null before onboarding, and returns institution with document metadata once submitted', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const docId = new Types.ObjectId();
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

    const emptyRes = await requestJson<InstitutionPayload>('/api/institutions/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyRes.body.data?.institution, null);

    mock.restoreAll();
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
      documents: [
        {
          documentId: docId,
          category: 'REGISTRATION_CERTIFICATE',
          originalFileName: 'reg.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2048,
          uploadedAt: new Date('2026-12-09T05:00:00.000Z'),
        },
      ],
      declarationAccepted: true,
      verificationStatus: 'REJECTED',
      rejectionReason: 'Registration certificate number could not be matched during review.',
      isActive: true,
      createdAt: new Date('2026-12-09T05:00:00.000Z'),
      updatedAt: new Date('2026-12-09T05:00:00.000Z'),
    }));

    const existingRes = await requestJson<InstitutionPayload>('/api/institutions/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(existingRes.status, 200);
    assert.equal(existingRes.body.data?.institution?.verificationStatus, 'REJECTED');
    assert.equal(existingRes.body.data?.institution?.documents.length, 1);
    assert.equal(
      existingRes.body.data?.institution?.documents[0].contentPath,
      `/api/institutions/documents/${docId.toString()}/content`
    );
  });

  test('resolves scheduled officer visit, inspection report progress, and hides internalReviewerNotes', async () => {
    const repId = new Types.ObjectId();
    const officerId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', (id: string) => ({
      select: async () => {
        if (id === officerId.toString()) {
          return { _id: officerId, name: 'Ananya Verma' };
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
      documents: [],
      declarationAccepted: true,
      verificationStatus: 'UNDER_REVIEW',
      verificationTracking: {
        assignedOfficerId: officerId,
        assignedAt: new Date('2026-12-09T09:00:00.000Z'),
        visitStatus: 'SCHEDULED',
        appointmentDate: new Date('2026-12-12T00:00:00.000Z'),
        appointmentTime: '11:00 AM – 12:30 PM',
        authorizedVisitNotes: 'Please keep original trust deed ready for verification.',
        internalReviewerNotes: 'CONFIDENTIAL_INTERNAL_NOTE_DO_NOT_EXPOSE',
        inspectionReportSubmitted: false,
      },
      submittedAt: new Date('2026-12-09T05:00:00.000Z'),
      isActive: true,
      createdAt: new Date('2026-12-09T05:00:00.000Z'),
      updatedAt: new Date('2026-12-09T09:05:00.000Z'),
    }));

    const res = await requestJson<InstitutionPayload>('/api/institutions/me', {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(res.status, 200);
    const tracking = res.body.data?.institution?.verificationTracking;
    assert.ok(tracking);
    assert.equal(tracking.assignedOfficerName, 'Ananya Verma');
    assert.equal(tracking.visitStatus, 'SCHEDULED');
    assert.equal(tracking.appointmentTime, '11:00 AM – 12:30 PM');
    assert.equal(
      tracking.authorizedVisitNotes,
      'Please keep original trust deed ready for verification.'
    );
    assert.equal(tracking.inspectionReportSubmitted, false);
    assert.equal('internalReviewerNotes' in tracking, false);
    assert.equal(JSON.stringify(res.body).includes('CONFIDENTIAL_INTERNAL_NOTE'), false);
  });
});

describe('GET /api/institutions/dashboard', () => {
  test('allows APPROVED institution representative and scopes metrics strictly to owned institution', async () => {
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
      documents: [],
      declarationAccepted: true,
      verificationStatus: 'APPROVED',
      verificationTracking: {
        visitStatus: 'COMPLETED',
        inspectionReportSubmitted: true,
        decidedAt: new Date('2026-12-09T08:00:00.000Z'),
      },
      submittedAt: new Date('2026-12-08T10:00:00.000Z'),
      isActive: true,
      createdAt: new Date('2026-12-08T10:00:00.000Z'),
      updatedAt: new Date('2026-12-09T08:00:00.000Z'),
    }));

    const { status, body } = await requestJson<{
      institution: { id: string; verificationStatus: string };
      stats: {
        activeRequests: number;
        incomingContributions: number;
        fulfilledRequests: number;
      };
      recentRequests: unknown[];
      recentContributions: unknown[];
    }>('/api/institutions/dashboard', {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data?.institution.id, institutionId.toString());
    assert.equal(body.data?.institution.verificationStatus, 'APPROVED');
    assert.equal(typeof body.data?.stats.activeRequests, 'number');
    assert.equal(typeof body.data?.stats.incomingContributions, 'number');
    assert.equal(typeof body.data?.stats.fulfilledRequests, 'number');
    assert.ok(Array.isArray(body.data?.recentRequests));
    assert.ok(Array.isArray(body.data?.recentContributions));
  });

  test('blocks PENDING, UNDER_REVIEW, REJECTED, and non-onboarded accounts with HTTP 403', async () => {
    for (const statusValue of ['PENDING', 'UNDER_REVIEW', 'REJECTED', null] as const) {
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

      mock.method(Institution, 'findOne', async () =>
        statusValue
          ? {
              _id: new Types.ObjectId(),
              name: 'Pending Care Home',
              institutionType: 'ORPHANAGE',
              description: 'Care',
              contactEmail: 'care@example.org',
              contactPhone: '9876543210',
              address: {
                street: '10 Road',
                city: 'Bengaluru',
                state: 'Karnataka',
                postalCode: '560004',
                country: 'India',
              },
              verificationStatus: statusValue,
              isActive: true,
            }
          : null
      );

      const { status, body } = await requestJson('/api/institutions/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });

      assert.equal(status, 403);
      assert.equal(body.success, false);
      assert.equal(
        body.code,
        statusValue ? 'INSTITUTION_NOT_APPROVED' : 'INSTITUTION_NOT_ONBOARDED'
      );
      mock.restoreAll();
    }
  });

  test('blocks unauthenticated requests (401) and other roles like DONOR (403)', async () => {
    const unauth = await requestJson('/api/institutions/dashboard');
    assert.equal(unauth.status, 401);

    const donorId = new Types.ObjectId();
    const donorToken = signTestJwt(donorId.toString(), 'DONOR');
    mock.method(User, 'findById', async () => ({
      _id: donorId,
      role: 'DONOR',
      isActive: true,
    }));

    const forbidden = await requestJson('/api/institutions/dashboard', {
      headers: { Authorization: `Bearer ${donorToken}` },
    });
    assert.equal(forbidden.status, 403);
  });
});

describe('Institutional Needs API (/api/institutions/needs)', () => {
  function mockApprovedRep(
    repId: Types.ObjectId,
    institutionId: Types.ObjectId,
    verificationStatus: 'APPROVED' | 'PENDING' = 'APPROVED'
  ) {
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
      description: 'Care home',
      contactEmail: 'office@ashakiran.org',
      contactPhone: '9876543210',
      address: {
        street: '42 Main Road',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        postalCode: '560004',
        country: 'India',
      },
      verificationStatus,
      isActive: true,
    }));
  }

  function futureDateIso(daysAhead = 10): string {
    const d = new Date(Date.now() + daysAhead * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }

  test('approved institution creates a requirement with server-owned quantities and ACTIVE status', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedRep(repId, institutionId, 'APPROVED');

    let capturedCreateArg: Record<string, unknown> | null = null;
    const createdNeedId = new Types.ObjectId();

    mock.method(NeedModel, 'create', async (doc: Record<string, unknown>) => {
      capturedCreateArg = doc;
      return {
        _id: createdNeedId,
        ...doc,
        createdAt: new Date('2026-12-09T10:00:00.000Z'),
        updatedAt: new Date('2026-12-09T10:00:00.000Z'),
      };
    });

    const { status, body } = await requestJson<{
      need: {
        id: string;
        institutionId: string;
        title: string;
        category: string;
        itemName: string;
        quantityRequired: number;
        fulfilledQuantity: number;
        remainingQuantity: number;
        unit: string;
        urgency: string;
        status: string;
      };
    }>('/api/institutions/needs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: 'Monthly Rice & Pulses Supply',
        category: 'GROCERIES',
        itemName: 'Sona Masoori Rice',
        description: 'Essential staple grain requirement for 65 children for December.',
        additionalDetails: '25 kg sealed sacks preferred before weekend.',
        quantityRequired: 150,
        unit: 'kg',
        urgency: 'HIGH',
        requiredByDate: futureDateIso(7),
      }),
    });

    assert.equal(status, 201);
    assert.equal(body.success, true);
    assert.ok(capturedCreateArg);
    assert.equal(String((capturedCreateArg as Record<string, unknown>).institutionId), institutionId.toString());
    assert.equal(body.data?.need.institutionId, institutionId.toString());
    assert.equal(body.data?.need.fulfilledQuantity, 0);
    assert.equal(body.data?.need.remainingQuantity, 150);
    assert.equal(body.data?.need.status, 'ACTIVE');
    assert.equal(body.data?.need.urgency, 'HIGH');
  });

  test('pending institution is rejected when creating or listing requirements', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedRep(repId, institutionId, 'PENDING');

    const createRes = await requestJson('/api/institutions/needs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: 'Winter Blankets Drive',
        category: 'CLOTHING',
        itemName: 'Woollen Blankets',
        description: 'Warm blankets required for elderly residents during winter nights.',
        quantityRequired: 30,
        unit: 'pieces',
        urgency: 'MEDIUM',
        requiredByDate: futureDateIso(12),
      }),
    });

    assert.equal(createRes.status, 403);
    assert.equal(createRes.body.code, 'INSTITUTION_NOT_APPROVED');

    const listRes = await requestJson('/api/institutions/needs', {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(listRes.status, 403);
    assert.equal(listRes.body.code, 'INSTITUTION_NOT_APPROVED');
  });

  test('rejects invalid quantity, past required-by date, and server-controlled client fields with HTTP 400', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedRep(repId, institutionId, 'APPROVED');

    const zeroQtyRes = await requestJson('/api/institutions/needs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: 'Clean Drinking Water',
        category: 'ESSENTIALS',
        itemName: 'Water Cans',
        description: 'Drinking water requirement for dining hall.',
        quantityRequired: 0,
        unit: 'litres',
        urgency: 'HIGH',
        requiredByDate: futureDateIso(5),
      }),
    });
    assert.equal(zeroQtyRes.status, 400);

    const pastDateRes = await requestJson('/api/institutions/needs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: 'Notebook Bundles',
        category: 'EDUCATION',
        itemName: 'Ruled Notebooks',
        description: 'School notebooks for upper primary students.',
        quantityRequired: 40,
        unit: 'sets',
        urgency: 'LOW',
        requiredByDate: '2020-01-15',
      }),
    });
    assert.equal(pastDateRes.status, 400);

    const tamperedRes = await requestJson('/api/institutions/needs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: 'Tampered Ownership Request',
        category: 'FOOD',
        itemName: 'Prepared Meals',
        description: 'Dinner packets for residents and caretakers.',
        quantityRequired: 50,
        fulfilledQuantity: 10,
        institutionId: new Types.ObjectId().toString(),
        unit: 'meals',
        urgency: 'MEDIUM',
        requiredByDate: futureDateIso(3),
      }),
    });
    assert.equal(tamperedRes.status, 400);
  });

  test('lists institution-owned requirements with counts and filters', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedRep(repId, institutionId, 'APPROVED');

    const stored = [
      {
        _id: new Types.ObjectId(),
        institutionId,
        title: 'Active Rice Request',
        category: 'GROCERIES',
        itemName: 'Rice',
        description: 'Rice supply for kitchen.',
        additionalDetails: '',
        quantityRequired: 100,
        fulfilledQuantity: 25,
        remainingQuantity: 75,
        unit: 'kg',
        urgency: 'HIGH',
        status: 'PARTIALLY_FULFILLED',
        requiredByDate: new Date(futureDateIso(5)),
        createdAt: new Date('2026-12-09T09:00:00.000Z'),
        updatedAt: new Date('2026-12-09T09:00:00.000Z'),
      },
      {
        _id: new Types.ObjectId(),
        institutionId,
        title: 'Completed Medicine Kit',
        category: 'MEDICINE',
        itemName: 'First Aid Kits',
        description: 'Infirmary first aid restock.',
        additionalDetails: '',
        quantityRequired: 10,
        fulfilledQuantity: 10,
        remainingQuantity: 0,
        unit: 'kits',
        urgency: 'MEDIUM',
        status: 'FULFILLED',
        requiredByDate: new Date(futureDateIso(8)),
        createdAt: new Date('2026-12-08T09:00:00.000Z'),
        updatedAt: new Date('2026-12-08T09:00:00.000Z'),
      },
      {
        _id: new Types.ObjectId(),
        institutionId,
        title: 'Closed Stationery Need',
        category: 'EDUCATION',
        itemName: 'Geometry Boxes',
        description: 'Term 2 supplies no longer needed.',
        additionalDetails: '',
        quantityRequired: 20,
        fulfilledQuantity: 0,
        remainingQuantity: 20,
        unit: 'sets',
        urgency: 'LOW',
        status: 'CLOSED',
        requiredByDate: new Date(futureDateIso(14)),
        closedAt: new Date('2026-12-08T11:00:00.000Z'),
        closeReason: 'Received offline donation.',
        createdAt: new Date('2026-12-07T09:00:00.000Z'),
        updatedAt: new Date('2026-12-08T11:00:00.000Z'),
      },
    ];

    mock.method(NeedModel, 'find', () => ({
      sort: async () => stored,
    }));

    const { status, body } = await requestJson<{
      needs: Array<{ id: string; status: string }>;
      counts: { all: number; active: number; fulfilled: number; closed: number };
    }>('/api/institutions/needs?status=FULFILLED', {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(status, 200);
    assert.deepEqual(body.data?.counts, {
      all: 3,
      active: 1,
      fulfilled: 1,
      closed: 1,
    });
    assert.equal(body.data?.needs.length, 1);
    assert.equal(body.data?.needs[0].status, 'FULFILLED');
  });

  test('prevents another institution from reading, editing, or closing a requirement', async () => {
    const repId = new Types.ObjectId();
    const myInstitutionId = new Types.ObjectId();
    const otherInstitutionId = new Types.ObjectId();
    const targetNeedId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedRep(repId, myInstitutionId, 'APPROVED');

    mock.method(NeedModel, 'findById', async () => ({
      _id: targetNeedId,
      institutionId: otherInstitutionId,
      title: 'Other Home Blankets',
      category: 'CLOTHING',
      itemName: 'Blankets',
      description: 'Other institution blanket request.',
      quantityRequired: 40,
      fulfilledQuantity: 0,
      remainingQuantity: 40,
      unit: 'pieces',
      urgency: 'HIGH',
      status: 'ACTIVE',
      requiredByDate: new Date(futureDateIso(6)),
    }));

    const readRes = await requestJson(`/api/institutions/needs/${targetNeedId.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(readRes.status, 403);
    assert.equal(readRes.body.code, 'NEED_ACCESS_DENIED');

    const editRes = await requestJson(`/api/institutions/needs/${targetNeedId.toString()}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ urgency: 'LOW' }),
    });
    assert.equal(editRes.status, 403);
    assert.equal(editRes.body.code, 'NEED_ACCESS_DENIED');

    const closeRes = await requestJson(
      `/api/institutions/needs/${targetNeedId.toString()}/close`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason: 'Unauthorized attempt' }),
      }
    );
    assert.equal(closeRes.status, 403);
    assert.equal(closeRes.body.code, 'NEED_ACCESS_DENIED');
  });

  test('enforces fulfilledQuantity <= quantityRequired invariant and valid status transitions', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const partialNeedId = new Types.ObjectId();
    const fulfilledNeedId = new Types.ObjectId();
    const closedNeedId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedRep(repId, institutionId, 'APPROVED');

    const partialDoc: Record<string, unknown> = {
      _id: partialNeedId,
      institutionId,
      title: 'Cooking Oil Supply',
      category: 'GROCERIES',
      itemName: 'Sunflower Oil',
      description: 'Cooking oil pouches for monthly meal preparation.',
      additionalDetails: '',
      quantityRequired: 50,
      fulfilledQuantity: 20,
      remainingQuantity: 30,
      unit: 'litres',
      urgency: 'MEDIUM',
      status: 'PARTIALLY_FULFILLED',
      requiredByDate: new Date(futureDateIso(10)),
      createdAt: new Date('2026-12-09T07:00:00.000Z'),
      updatedAt: new Date('2026-12-09T08:00:00.000Z'),
      save: async () => partialDoc,
    };

    const fulfilledDoc: Record<string, unknown> = {
      _id: fulfilledNeedId,
      institutionId,
      title: 'Fulfilled Medicine Kits',
      category: 'MEDICINE',
      itemName: 'Kits',
      description: 'Complete medical kit requirement.',
      quantityRequired: 10,
      fulfilledQuantity: 10,
      remainingQuantity: 0,
      unit: 'kits',
      urgency: 'LOW',
      status: 'FULFILLED',
      requiredByDate: new Date(futureDateIso(10)),
      save: async () => fulfilledDoc,
    };

    const closedDoc: Record<string, unknown> = {
      _id: closedNeedId,
      institutionId,
      title: 'Already Closed Need',
      category: 'HYGIENE',
      itemName: 'Soap Bars',
      description: 'Soap requirement closed earlier.',
      quantityRequired: 100,
      fulfilledQuantity: 0,
      remainingQuantity: 100,
      unit: 'pieces',
      urgency: 'LOW',
      status: 'CLOSED',
      requiredByDate: new Date(futureDateIso(10)),
      save: async () => closedDoc,
    };

    mock.method(NeedModel, 'findById', async (id: string) => {
      if (id === partialNeedId.toString()) return partialDoc;
      if (id === fulfilledNeedId.toString()) return fulfilledDoc;
      if (id === closedNeedId.toString()) return closedDoc;
      return null;
    });

    // Reject reducing quantityRequired below fulfilledQuantity (20)
    const belowFulfilledRes = await requestJson(
      `/api/institutions/needs/${partialNeedId.toString()}`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ quantityRequired: 15 }),
      }
    );
    assert.equal(belowFulfilledRes.status, 400);
    assert.equal(belowFulfilledRes.body.code, 'QUANTITY_BELOW_FULFILLED');

    // Allow reducing quantityRequired to match fulfilledQuantity (20 -> 0 remaining -> FULFILLED)
    const matchFulfilledRes = await requestJson<{
      need: { remainingQuantity: number; status: string };
    }>(`/api/institutions/needs/${partialNeedId.toString()}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ quantityRequired: 20, urgency: 'LOW' }),
    });
    assert.equal(matchFulfilledRes.status, 200);
    assert.equal(matchFulfilledRes.body.data?.need.remainingQuantity, 0);
    assert.equal(matchFulfilledRes.body.data?.need.status, 'FULFILLED');

    // Reject editing a FULFILLED or CLOSED need
    const editFulfilledRes = await requestJson(
      `/api/institutions/needs/${fulfilledNeedId.toString()}`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: 'Should Fail' }),
      }
    );
    assert.equal(editFulfilledRes.status, 409);
    assert.equal(editFulfilledRes.body.code, 'INVALID_NEED_STATUS_TRANSITION');

    // Reject closing FULFILLED or already CLOSED need
    const closeFulfilledRes = await requestJson(
      `/api/institutions/needs/${fulfilledNeedId.toString()}/close`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason: 'Cannot close fulfilled' }),
      }
    );
    assert.equal(closeFulfilledRes.status, 409);
    assert.equal(closeFulfilledRes.body.code, 'INVALID_NEED_STATUS_TRANSITION');

    const closeClosedRes = await requestJson(
      `/api/institutions/needs/${closedNeedId.toString()}/close`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.equal(closeClosedRes.status, 409);
    assert.equal(closeClosedRes.body.code, 'INVALID_NEED_STATUS_TRANSITION');
  });

  test('Need schema computes remainingQuantity and rejects fulfilledQuantity > quantityRequired', async () => {
    const needDoc = new NeedModel({
      institutionId: new Types.ObjectId(),
      createdByUserId: new Types.ObjectId(),
      title: 'Schema Invariant Check',
      category: 'FOOD',
      itemName: 'Bread Loaves',
      description: 'Fresh breakfast supply for 40 children.',
      quantityRequired: 20,
      fulfilledQuantity: 25,
      remainingQuantity: 0,
      unit: 'packets',
      urgency: 'HIGH',
      status: 'ACTIVE',
      requiredByDate: new Date(futureDateIso(4)),
    });

    await assert.rejects(needDoc.validate(), /less than fulfilled quantity/);

    const validDoc = new NeedModel({
      institutionId: new Types.ObjectId(),
      createdByUserId: new Types.ObjectId(),
      title: 'Valid Schema Check',
      category: 'FOOD',
      itemName: 'Bread Loaves',
      description: 'Fresh breakfast supply for 40 children.',
      quantityRequired: 20,
      fulfilledQuantity: 5,
      unit: 'packets',
      urgency: 'HIGH',
      status: 'PARTIALLY_FULFILLED',
      requiredByDate: new Date(futureDateIso(4)),
    });

    await validDoc.validate();
    assert.equal(validDoc.remainingQuantity, 15);
  });
});

describe('Incoming Contributions API (/api/institutions/contributions)', () => {
  function mockApprovedAccount(
    repId: Types.ObjectId,
    institutionId: Types.ObjectId,
    verificationStatus: 'APPROVED' | 'PENDING' = 'APPROVED'
  ) {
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
      description: 'Care home',
      contactEmail: 'office@ashakiran.org',
      contactPhone: '9876543210',
      address: {
        street: '42 Main Road',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        postalCode: '560004',
        country: 'India',
      },
      verificationStatus,
      isActive: true,
    }));
  }

  test('approved institution views contributions without exposing donor PII, while pending is blocked', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const contribId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mockApprovedAccount(repId, institutionId, 'APPROVED');

    mock.method(contributionStore, 'findByInstitution', async () => [
      {
        _id: contribId,
        donorId: new Types.ObjectId(),
        donorName: 'Greenwoods Resident Welfare Group',
        donorEmail: 'private@example.com',
        donorPhone: '9999999999',
        institutionId,
        needId,
        communityId: new Types.ObjectId(),
        communityName: 'Greenwoods Residency',
        sourceType: 'COMMUNITY',
        quantity: 25,
        unit: 'kg',
        status: 'SUBMITTED',
        createdAt: new Date('2026-12-09T09:00:00.000Z'),
        updatedAt: new Date('2026-12-09T09:00:00.000Z'),
      } as StoredContributionDoc,
    ]);

    mock.method(contributionStore, 'findNeedsByIds', async () => {
      const m = new Map<string, NeedCapacityRecord>();
      m.set(needId.toString(), {
        _id: needId,
        institutionId,
        title: 'Monthly Rice Requirement',
        category: 'GROCERIES',
        itemName: 'Rice',
        quantityRequired: 100,
        fulfilledQuantity: 0,
        reservedQuantity: 0,
        remainingQuantity: 100,
        unit: 'kg',
        status: 'ACTIVE',
      });
      return m;
    });

    const listRes = await requestJson<{
      contributions: Array<Record<string, unknown>>;
      counts: { all: number; pendingReview: number };
    }>('/api/institutions/contributions?statusGroup=PENDING_REVIEW', {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data?.counts.all, 1);
    assert.equal(listRes.body.data?.counts.pendingReview, 1);
    assert.equal(listRes.body.data?.contributions.length, 1);
    assert.equal(listRes.body.data?.contributions[0].sourceType, 'COMMUNITY');
    assert.equal(listRes.body.data?.contributions[0].needTitle, 'Monthly Rice Requirement');
    assert.equal(listRes.body.data?.contributions[0].donorName, 'Greenwoods Residency');
    assert.equal('donorEmail' in listRes.body.data!.contributions[0], false);
    assert.equal('donorPhone' in listRes.body.data!.contributions[0], false);

    mock.restoreAll();
    mockApprovedAccount(repId, institutionId, 'PENDING');
    const pendingRes = await requestJson('/api/institutions/contributions', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(pendingRes.status, 403);
    assert.equal(pendingRes.body.code, 'INSTITUTION_NOT_APPROVED');
  });

  test('blocks access, acceptance, and rejection of another institution contribution', async () => {
    const repId = new Types.ObjectId();
    const myInstitutionId = new Types.ObjectId();
    const otherInstitutionId = new Types.ObjectId();
    const contribId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mockApprovedAccount(repId, myInstitutionId, 'APPROVED');
    mock.method(contributionStore, 'findById', async () => ({
      _id: contribId,
      institutionId: otherInstitutionId,
      needId: new Types.ObjectId(),
      donorName: 'Aarav',
      quantity: 10,
      unit: 'kg',
      status: 'SUBMITTED',
    }));

    const getRes = await requestJson(`/api/institutions/contributions/${contribId.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(getRes.status, 403);
    assert.equal(getRes.body.code, 'CONTRIBUTION_ACCESS_DENIED');

    const acceptRes = await requestJson(
      `/api/institutions/contributions/${contribId.toString()}/accept`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.equal(acceptRes.status, 403);
    assert.equal(acceptRes.body.code, 'CONTRIBUTION_ACCESS_DENIED');

    const rejectRes = await requestJson(
      `/api/institutions/contributions/${contribId.toString()}/reject`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rejectionReason: 'Belongs to another institution' }),
      }
    );
    assert.equal(rejectRes.status, 403);
    assert.equal(rejectRes.body.code, 'CONTRIBUTION_ACCESS_DENIED');
  });

  test('accepts pending contribution cleanly, reserves capacity without confirming receipt, and blocks duplicate/post-accept transitions', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const contribId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId, 'APPROVED');

    const contributionDoc: StoredContributionDoc = {
      _id: contribId,
      institutionId,
      needId,
      donorName: 'Aarav Menon',
      sourceType: 'INDIVIDUAL',
      quantity: 30,
      unit: 'kg',
      status: 'SUBMITTED',
      acceptedAt: null,
      rejectedAt: null,
      rejectionReason: null,
      receivedQuantity: null,
      receiptConfirmedAt: null,
      createdAt: new Date('2026-12-09T09:00:00.000Z'),
      updatedAt: new Date('2026-12-09T09:00:00.000Z'),
    };

    const needState: NeedCapacityRecord = {
      _id: needId,
      institutionId,
      title: 'Daily Kitchen Rice',
      category: 'GROCERIES',
      itemName: 'Rice',
      quantityRequired: 100,
      fulfilledQuantity: 10,
      reservedQuantity: 0,
      remainingQuantity: 90,
      unit: 'kg',
      status: 'PARTIALLY_FULFILLED',
    };

    mock.method(contributionStore, 'findById', async () => ({ ...contributionDoc }));
    mock.method(contributionStore, 'findNeedById', async () => ({ ...needState }));
    mock.method(
      contributionStore,
      'runInOptionalTransaction',
      async <T>(work: () => Promise<T>) => work()
    );
    mock.method(
      contributionStore,
      'reserveNeedCapacityAtomic',
      async (params: { quantity: number }) => {
        const available =
          needState.quantityRequired -
          needState.fulfilledQuantity -
          (needState.reservedQuantity ?? 0);
        if (available < params.quantity) return null;
        needState.reservedQuantity = (needState.reservedQuantity ?? 0) + params.quantity;
        return { ...needState };
      }
    );
    mock.method(
      contributionStore,
      'transitionSubmittedStatus',
      async (params: { nextStatus: 'ACCEPTED' | 'REJECTED' }) => {
        if (contributionDoc.status !== 'SUBMITTED') return null;
        contributionDoc.status = params.nextStatus;
        contributionDoc.acceptedAt = new Date('2026-12-09T10:00:00.000Z');
        return { ...contributionDoc };
      }
    );

    const acceptRes = await requestJson<{
      contribution: {
        status: string;
        acceptedAt: string | null;
        receivedQuantity: number | null;
        receiptConfirmedAt: string | null;
      };
      linkedNeed: {
        fulfilledQuantity: number;
        reservedQuantity: number;
        remainingQuantity: number;
      };
    }>(`/api/institutions/contributions/${contribId.toString()}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data?.contribution.status, 'ACCEPTED');
    assert.ok(acceptRes.body.data?.contribution.acceptedAt);
    assert.equal(acceptRes.body.data?.contribution.receivedQuantity, null);
    assert.equal(acceptRes.body.data?.contribution.receiptConfirmedAt, null);
    assert.equal(acceptRes.body.data?.linkedNeed.fulfilledQuantity, 10);
    assert.equal(acceptRes.body.data?.linkedNeed.reservedQuantity, 30);
    assert.equal(acceptRes.body.data?.linkedNeed.remainingQuantity, 90);

    // Duplicate acceptance prevented
    const duplicateAccept = await requestJson(
      `/api/institutions/contributions/${contribId.toString()}/accept`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.equal(duplicateAccept.status, 409);
    assert.equal(duplicateAccept.body.code, 'DUPLICATE_CONTRIBUTION_DECISION');

    // Rejection after acceptance prevented
    const rejectAfterAccept = await requestJson(
      `/api/institutions/contributions/${contribId.toString()}/reject`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rejectionReason: 'Cannot reject after accept' }),
      }
    );
    assert.equal(rejectAfterAccept.status, 409);
    assert.equal(rejectAfterAccept.body.code, 'INVALID_CONTRIBUTION_TRANSITION');
  });

  test('requires valid reason on reject, saves reason, and rejects duplicate/post-reject decisions', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const contribId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId, 'APPROVED');

    const contributionDoc: StoredContributionDoc = {
      _id: contribId,
      institutionId,
      needId,
      donorName: 'Food Hub',
      sourceType: 'RESTAURANT',
      quantity: 20,
      unit: 'meals',
      status: 'SUBMITTED',
      createdAt: new Date('2026-12-09T09:00:00.000Z'),
    };

    mock.method(contributionStore, 'findById', async () => ({ ...contributionDoc }));
    mock.method(contributionStore, 'findNeedById', async () => null);
    mock.method(
      contributionStore,
      'transitionSubmittedStatus',
      async (params: { nextStatus: 'ACCEPTED' | 'REJECTED'; rejectionReason?: string }) => {
        if (contributionDoc.status !== 'SUBMITTED') return null;
        contributionDoc.status = params.nextStatus;
        contributionDoc.rejectedAt = new Date('2026-12-09T10:15:00.000Z');
        contributionDoc.rejectionReason = params.rejectionReason ?? null;
        return { ...contributionDoc };
      }
    );

    const missingReasonRes = await requestJson(
      `/api/institutions/contributions/${contribId.toString()}/reject`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rejectionReason: '   ' }),
      }
    );
    assert.equal(missingReasonRes.status, 400);

    const validRejectRes = await requestJson<{
      contribution: { status: string; rejectionReason: string | null; rejectedAt: string | null };
    }>(`/api/institutions/contributions/${contribId.toString()}/reject`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        rejectionReason: 'Evening kitchen closed for maintenance today.',
      }),
    });
    assert.equal(validRejectRes.status, 200);
    assert.equal(validRejectRes.body.data?.contribution.status, 'REJECTED');
    assert.equal(
      validRejectRes.body.data?.contribution.rejectionReason,
      'Evening kitchen closed for maintenance today.'
    );
    assert.ok(validRejectRes.body.data?.contribution.rejectedAt);

    const duplicateReject = await requestJson(
      `/api/institutions/contributions/${contribId.toString()}/reject`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rejectionReason: 'Second reject attempt' }),
      }
    );
    assert.equal(duplicateReject.status, 409);
    assert.equal(duplicateReject.body.code, 'DUPLICATE_CONTRIBUTION_DECISION');

    const acceptAfterReject = await requestJson(
      `/api/institutions/contributions/${contribId.toString()}/accept`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.equal(acceptAfterReject.status, 409);
    assert.equal(acceptAfterReject.body.code, 'INVALID_CONTRIBUTION_TRANSITION');
  });

  test('blocks acceptance for CLOSED/FULFILLED needs and prevents concurrent over-allocation', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const closedNeedId = new Types.ObjectId();
    const sharedNeedId = new Types.ObjectId();
    const contribClosedId = new Types.ObjectId();
    const contribRaceA = new Types.ObjectId();
    const contribRaceB = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId, 'APPROVED');

    const sharedNeed: NeedCapacityRecord = {
      _id: sharedNeedId,
      institutionId,
      title: 'Blanket Drive',
      category: 'CLOTHING',
      itemName: 'Blankets',
      quantityRequired: 50,
      fulfilledQuantity: 0,
      reservedQuantity: 0,
      remainingQuantity: 50,
      unit: 'pieces',
      status: 'ACTIVE',
    };

    const contributionsMap = new Map<string, StoredContributionDoc>([
      [
        contribClosedId.toString(),
        {
          _id: contribClosedId,
          institutionId,
          needId: closedNeedId,
          donorName: 'Donor X',
          quantity: 10,
          unit: 'pieces',
          status: 'SUBMITTED',
        },
      ],
      [
        contribRaceA.toString(),
        {
          _id: contribRaceA,
          institutionId,
          needId: sharedNeedId,
          donorName: 'Donor A',
          quantity: 35,
          unit: 'pieces',
          status: 'SUBMITTED',
        },
      ],
      [
        contribRaceB.toString(),
        {
          _id: contribRaceB,
          institutionId,
          needId: sharedNeedId,
          donorName: 'Donor B',
          quantity: 35,
          unit: 'pieces',
          status: 'SUBMITTED',
        },
      ],
    ]);

    mock.method(contributionStore, 'findById', async (id: string) => {
      const found = contributionsMap.get(id);
      return found ? { ...found } : null;
    });
    mock.method(contributionStore, 'findNeedById', async (id: string) => {
      if (id === closedNeedId.toString()) {
        return {
          _id: closedNeedId,
          institutionId,
          title: 'Closed Need',
          category: 'CLOTHING',
          itemName: 'Blankets',
          quantityRequired: 50,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          remainingQuantity: 50,
          unit: 'pieces',
          status: 'CLOSED',
        };
      }
      if (id === sharedNeedId.toString()) {
        return { ...sharedNeed };
      }
      return null;
    });
    mock.method(
      contributionStore,
      'runInOptionalTransaction',
      async <T>(work: () => Promise<T>) => work()
    );
    mock.method(
      contributionStore,
      'reserveNeedCapacityAtomic',
      async (params: { quantity: number }) => {
        const available =
          sharedNeed.quantityRequired -
          sharedNeed.fulfilledQuantity -
          (sharedNeed.reservedQuantity ?? 0);
        if (available < params.quantity) {
          return null;
        }
        sharedNeed.reservedQuantity = (sharedNeed.reservedQuantity ?? 0) + params.quantity;
        return { ...sharedNeed };
      }
    );
    mock.method(
      contributionStore,
      'transitionSubmittedStatus',
      async (params: { contributionId: string; nextStatus: 'ACCEPTED' | 'REJECTED' }) => {
        const doc = contributionsMap.get(params.contributionId);
        if (!doc || doc.status !== 'SUBMITTED') return null;
        doc.status = params.nextStatus;
        doc.acceptedAt = new Date();
        return { ...doc };
      }
    );

    // 1. Closed need rejected
    const closedRes = await requestJson(
      `/api/institutions/contributions/${contribClosedId.toString()}/accept`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.equal(closedRes.status, 409);
    assert.equal(closedRes.body.code, 'NEED_NOT_ACCEPTING_CONTRIBUTIONS');

    // 2. Two concurrent accept requests for 35 each against 50 capacity
    const [raceResA, raceResB] = await Promise.all([
      requestJson(`/api/institutions/contributions/${contribRaceA.toString()}/accept`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      }),
      requestJson(`/api/institutions/contributions/${contribRaceB.toString()}/accept`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);

    const statuses = [raceResA.status, raceResB.status].sort();
    assert.deepEqual(statuses, [200, 409]);
    assert.equal(sharedNeed.reservedQuantity, 35);
  });
});

describe('Delivery, Receipt Confirmation, Profile Update & History APIs', () => {
  function mockApprovedAccount(repId: Types.ObjectId, institutionId: Types.ObjectId) {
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
      description: 'Care home for children',
      contactEmail: 'office@ashakiran.org',
      contactPhone: '9876543210',
      residentCapacity: 65,
      address: {
        street: '42 Main Road',
        city: 'Bengaluru',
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
      documents: [],
      declarationAccepted: true,
      verificationStatus: 'APPROVED',
      verificationTracking: {
        visitStatus: 'COMPLETED',
        inspectionReportSubmitted: true,
        decidedAt: new Date('2026-12-09T07:00:00.000Z'),
      },
      submittedAt: new Date('2026-12-08T09:00:00.000Z'),
      isActive: true,
      createdAt: new Date('2026-12-08T09:00:00.000Z'),
      updatedAt: new Date('2026-12-09T07:00:00.000Z'),
    }));
  }

  test('records delivery and confirms receipt while settling reservedQuantity into fulfilledQuantity atomically', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const contribId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId);

    const contribState: StoredContributionDoc = {
      _id: contribId,
      institutionId,
      needId,
      donorName: 'Indiranagar Community',
      sourceType: 'COMMUNITY',
      quantity: 40,
      unit: 'kg',
      status: 'ACCEPTED',
      acceptedAt: new Date('2026-12-09T09:00:00.000Z'),
      createdAt: new Date('2026-12-09T08:00:00.000Z'),
    };

    const needState: NeedCapacityRecord = {
      _id: needId,
      institutionId,
      title: 'Rice Stock',
      category: 'GROCERIES',
      itemName: 'Rice',
      quantityRequired: 50,
      fulfilledQuantity: 0,
      reservedQuantity: 40,
      remainingQuantity: 50,
      unit: 'kg',
      status: 'ACTIVE',
    };

    mock.method(contributionStore, 'findById', async () => ({ ...contribState }));
    mock.method(contributionStore, 'findNeedById', async () => ({ ...needState }));
    mock.method(
      contributionStore,
      'runInOptionalTransaction',
      async <T>(work: () => Promise<T>) => work()
    );
    mock.method(
      contributionStore,
      'markContributionDelivered',
      async (params: { input: { method?: string; notes?: string } }) => {
        if (contribState.status !== 'ACCEPTED') return null;
        contribState.status = 'DELIVERED';
        contribState.deliveredAt = new Date('2026-12-09T11:00:00.000Z');
        contribState.pickupDetails = {
          method: params.input.method ?? 'DROP_OFF',
          notes: params.input.notes ?? null,
        };
        return { ...contribState };
      }
    );
    mock.method(
      contributionStore,
      'claimContributionForReceipt',
      async (params: { receivedQuantity: number; receiptNotes?: string }) => {
        if (contribState.status !== 'DELIVERED') return null;
        contribState.status = 'RECEIPT_CONFIRMED';
        contribState.receivedQuantity = params.receivedQuantity;
        contribState.receiptNotes = params.receiptNotes ?? null;
        contribState.receiptConfirmedAt = new Date('2026-12-09T11:30:00.000Z');
        return { ...contribState };
      }
    );
    mock.method(
      contributionStore,
      'settleNeedOnReceipt',
      async (params: { pledgedQuantity: number; receivedQuantity: number }) => {
        needState.reservedQuantity = Math.max(
          0,
          (needState.reservedQuantity ?? 0) - params.pledgedQuantity
        );
        needState.fulfilledQuantity += params.receivedQuantity;
        needState.remainingQuantity =
          needState.quantityRequired - needState.fulfilledQuantity;
        needState.status =
          needState.remainingQuantity === 0 ? 'FULFILLED' : 'PARTIALLY_FULFILLED';
        return { ...needState };
      }
    );

    const delivRes = await requestJson<{ contribution: { status: string; deliveredAt: string } }>(
      `/api/institutions/contributions/${contribId.toString()}/delivery`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ method: 'DROP_OFF', notes: 'Dropped at reception' }),
      }
    );
    assert.equal(delivRes.status, 200);
    assert.equal(delivRes.body.data?.contribution.status, 'DELIVERED');
    assert.equal(needState.fulfilledQuantity, 0);

    // Over-pledged received quantity rejected
    const badQtyRes = await requestJson(
      `/api/institutions/contributions/${contribId.toString()}/confirm-receipt`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ receivedQuantity: 45 }),
      }
    );
    assert.equal(badQtyRes.status, 400);

    // Confirm partial receipt 30 / 40 pledged -> releases 40 reserved, sets 30 fulfilled, 20 remaining
    const confirmRes = await requestJson<{
      contribution: { status: string; receivedQuantity: number; receiptNotes: string | null };
      linkedNeed: {
        reservedQuantity: number;
        fulfilledQuantity: number;
        remainingQuantity: number;
        status: string;
      };
    }>(`/api/institutions/contributions/${contribId.toString()}/confirm-receipt`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        receivedQuantity: 30,
        receiptNotes: '30 kg sacks verified',
      }),
    });
    assert.equal(confirmRes.status, 200);
    assert.equal(confirmRes.body.data?.contribution.status, 'RECEIPT_CONFIRMED');
    assert.equal(confirmRes.body.data?.contribution.receivedQuantity, 30);
    assert.equal(confirmRes.body.data?.linkedNeed.reservedQuantity, 0);
    assert.equal(confirmRes.body.data?.linkedNeed.fulfilledQuantity, 30);
    assert.equal(confirmRes.body.data?.linkedNeed.remainingQuantity, 20);
    assert.equal(confirmRes.body.data?.linkedNeed.status, 'PARTIALLY_FULFILLED');

    // Duplicate confirm blocked
    const dupConfirmRes = await requestJson(
      `/api/institutions/contributions/${contribId.toString()}/confirm-receipt`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ receivedQuantity: 10 }),
      }
    );
    assert.equal(dupConfirmRes.status, 409);
  });

  test('updates allowed profile fields and fetches real database history', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId);

    const forbiddenProfileRes = await requestJson('/api/institutions/profile', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ verificationStatus: 'REJECTED' }),
    });
    assert.equal(forbiddenProfileRes.status, 400);

    mock.method(Institution, 'findOneAndUpdate', async () => ({
      _id: institutionId,
      name: 'Asha Kiran Children Home',
      institutionType: 'ORPHANAGE',
      registrationNumber: 'REG/KA/2021/0042',
      description: 'Updated description for 80 children residential support.',
      contactEmail: 'updated@ashakiran.org',
      contactPhone: '9876543210',
      residentCapacity: 80,
      address: {
        street: '42 Main Road',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        postalCode: '560004',
        country: 'India',
      },
      representativeProfile: {
        userId: repId,
        designation: 'Executive Director',
        contactPhone: '9845012345',
      },
      documents: [],
      declarationAccepted: true,
      verificationStatus: 'APPROVED',
      verificationTracking: {
        visitStatus: 'COMPLETED',
        inspectionReportSubmitted: true,
        decidedAt: new Date('2026-12-09T07:00:00.000Z'),
      },
      isActive: true,
    }));

    const updateRes = await requestJson<{
      institution: { residentCapacity: number; representative: { designation: string } };
    }>('/api/institutions/profile', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        residentCapacity: 80,
        contactEmail: 'updated@ashakiran.org',
        representativeDesignation: 'Executive Director',
      }),
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data?.institution.residentCapacity, 80);
    assert.equal(
      updateRes.body.data?.institution.representative.designation,
      'Executive Director'
    );

    mock.method(contributionStore, 'findAllNeedsByInstitution', async () => [
      {
        _id: new Types.ObjectId(),
        institutionId,
        title: 'Fulfilled Pantry Need',
        category: 'GROCERIES',
        itemName: 'Rice',
        quantityRequired: 20,
        fulfilledQuantity: 20,
        reservedQuantity: 0,
        remainingQuantity: 0,
        unit: 'kg',
        status: 'FULFILLED',
        createdAt: new Date('2026-12-09T08:00:00.000Z'),
        updatedAt: new Date('2026-12-09T10:00:00.000Z'),
      },
    ]);
    mock.method(contributionStore, 'findByInstitution', async () => []);

    const historyRes = await requestJson<{
      completedNeeds: unknown[];
      timeline: Array<{ eventType: string }>;
    }>('/api/institutions/history', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(historyRes.status, 200);
    assert.equal(historyRes.body.data?.completedNeeds.length, 1);
    assert.ok(historyRes.body.data!.timeline.length >= 2);
  });

  test('Verification workflow enforces strict RBAC across Admin, assigned Officer, and Institution visit coordination', async () => {
    const adminId = new Types.ObjectId();
    const officerId = new Types.ObjectId();
    const otherOfficerId = new Types.ObjectId();
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const docId = new Types.ObjectId();

    const adminToken = signTestJwt(adminId.toString(), 'ADMIN');
    const officerToken = signTestJwt(officerId.toString(), 'VERIFICATION_OFFICER');
    const otherOfficerToken = signTestJwt(
      otherOfficerId.toString(),
      'VERIFICATION_OFFICER'
    );
    const repToken = signTestJwt(
      repId.toString(),
      'INSTITUTION_REPRESENTATIVE'
    );

    const userRecords = new Map<string, Record<string, unknown>>([
      [
        adminId.toString(),
        {
          _id: adminId,
          id: adminId.toString(),
          name: 'Admin Reviewer',
          email: 'admin@hridaya.test',
          phone: '9000000001',
          role: 'ADMIN',
          isActive: true,
        },
      ],
      [
        officerId.toString(),
        {
          _id: officerId,
          id: officerId.toString(),
          name: 'Assigned Field Officer',
          email: 'officer1@hridaya.test',
          phone: '9000000002',
          role: 'VERIFICATION_OFFICER',
          isActive: true,
        },
      ],
      [
        otherOfficerId.toString(),
        {
          _id: otherOfficerId,
          id: otherOfficerId.toString(),
          name: 'Other Field Officer',
          email: 'officer2@hridaya.test',
          phone: '9000000003',
          role: 'VERIFICATION_OFFICER',
          isActive: true,
        },
      ],
      [
        repId.toString(),
        {
          _id: repId,
          id: repId.toString(),
          name: 'Institution Rep',
          email: 'rep@hridaya.test',
          phone: '9876543210',
          role: 'INSTITUTION_REPRESENTATIVE',
          isActive: true,
        },
      ],
    ]);

    const institutionState: Record<string, unknown> = {
      _id: institutionId,
      id: institutionId.toString(),
      name: 'Grace Verification Home',
      institutionType: 'ORPHANAGE',
      registrationNumber: 'REG/TN/2024/1188',
      description: 'Verification workflow integration institution fixture.',
      contactEmail: 'contact@gracehome.test',
      contactPhone: '9876543210',
      residentCapacity: 40,
      address: {
        street: '10 Temple Avenue',
        city: 'Chennai',
        district: 'Chennai',
        state: 'Tamil Nadu',
        postalCode: '600001',
        country: 'India',
      },
      representatives: [repId],
      representativeProfile: {
        userId: repId,
        designation: 'Trustee',
        contactPhone: '9876543210',
      },
      documents: [
        {
          documentId: docId,
          category: 'REGISTRATION_CERTIFICATE',
          originalFileName: 'reg.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          uploadedAt: new Date('2026-12-09T05:00:00.000Z'),
        },
      ],
      declarationAccepted: true,
      verificationStatus: 'PENDING',
      verificationTracking: {
        visitStatus: 'NOT_SCHEDULED',
        inspectionReportSubmitted: false,
      },
      isActive: true,
      createdAt: new Date('2026-12-09T05:00:00.000Z'),
      updatedAt: new Date('2026-12-09T05:00:00.000Z'),
    };

    const chainQuery = <T>(result: T) => ({
      select: async () => result,
      sort: () => ({
        select: async () => result,
      }),
    });

    mock.method(User, 'findById', (id: unknown) =>
      chainQuery(userRecords.get(String(id)) ?? null)
    );
    mock.method(User, 'find', (filter: Record<string, unknown>) => {
      if (filter.role === 'VERIFICATION_OFFICER') {
        const list = Array.from(userRecords.values()).filter(
          (u) => u.role === 'VERIFICATION_OFFICER' && u.isActive
        );
        return chainQuery(list);
      }
      const inClause = (filter._id as { $in?: Types.ObjectId[] } | undefined)?.$in ?? [];
      const matched = inClause
        .map((id) => userRecords.get(id.toString()))
        .filter((u): u is Record<string, unknown> => Boolean(u));
      return chainQuery(matched);
    });

    const matchesFilter = (filter: Record<string, unknown>): boolean => {
      const targetOfficer = filter['verificationTracking.assignedOfficerId'];
      if (targetOfficer) {
        const assigned = (
          institutionState.verificationTracking as Record<string, unknown>
        ).assignedOfficerId;
        if (!assigned || String(assigned) !== String(targetOfficer)) {
          return false;
        }
      }
      if (filter._id && String(filter._id) !== institutionId.toString()) {
        return false;
      }
      return true;
    };

    mock.method(Institution, 'find', (filter: Record<string, unknown>) => ({
      select: () => ({
        sort: async () => (matchesFilter(filter) ? [institutionState] : []),
      }),
    }));
    mock.method(Institution, 'findOne', (filter: Record<string, unknown>) => {
      const matched = matchesFilter(filter) ? institutionState : null;
      return {
        select: async () => matched,
        then: (resolve: (val: unknown) => unknown) => resolve(matched),
      };
    });
    mock.method(
      Institution,
      'findOneAndUpdate',
      (
        filter: Record<string, unknown>,
        update: { $set?: Record<string, unknown>; $unset?: Record<string, unknown> }
      ) => {
        if (!matchesFilter(filter)) {
          return {
            select: async () => null,
            then: (resolve: (val: unknown) => unknown) => resolve(null),
          };
        }
        const tracking =
          (institutionState.verificationTracking as Record<string, unknown>) ?? {};
        for (const [key, val] of Object.entries(update.$set ?? {})) {
          if (key.startsWith('verificationTracking.')) {
            tracking[key.slice('verificationTracking.'.length)] = val;
          } else {
            institutionState[key] = val;
          }
        }
        for (const key of Object.keys(update.$unset ?? {})) {
          if (key.startsWith('verificationTracking.')) {
            delete tracking[key.slice('verificationTracking.'.length)];
          } else {
            delete institutionState[key];
          }
        }
        institutionState.verificationTracking = tracking;
        return {
          select: async () => institutionState,
          then: (resolve: (val: unknown) => unknown) => resolve(institutionState),
        };
      }
    );

    mock.method(InstitutionDocumentModel, 'findById', () => ({
      select: async () => ({
        _id: docId,
        ownerUserId: repId,
        institutionId,
        category: 'REGISTRATION_CERTIFICATE',
        originalFileName: 'reg.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
      }),
    }));

    // 1. Role guards: non-Admin blocked from /api/verification/applications & /assign
    const repQueueRes = await requestJson('/api/verification/applications', {
      headers: { Authorization: `Bearer ${repToken}` },
    });
    assert.equal(repQueueRes.status, 403);

    const officerAssignAttempt = await requestJson('/api/verification/assign', {
      method: 'POST',
      headers: { Authorization: `Bearer ${officerToken}` },
      body: JSON.stringify({
        institutionId: institutionId.toString(),
        officerId: officerId.toString(),
      }),
    });
    assert.equal(officerAssignAttempt.status, 403);

    // 2. Admin approves BEFORE officer/report -> blocked 409
    const prematureApproveRes = await requestJson(
      `/api/verification/${institutionId.toString()}/decision`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ decision: 'APPROVED' }),
      }
    );
    assert.equal(prematureApproveRes.status, 409);

    // 3. Admin assigns Field Officer -> moves status to UNDER_REVIEW
    const assignRes = await requestJson<{
      application: {
        verificationStatus: string;
        verificationTracking: { assignedOfficerId: string | null };
      };
    }>('/api/verification/assign', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        institutionId: institutionId.toString(),
        officerId: officerId.toString(),
      }),
    });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.body.data?.application.verificationStatus, 'UNDER_REVIEW');
    assert.equal(
      assignRes.body.data?.application.verificationTracking.assignedOfficerId,
      officerId.toString()
    );

    // 4. Unassigned Officer cannot view detail, schedule visit, or access private doc (403)
    const otherOfficerDetailRes = await requestJson(
      `/api/verification/applications/${institutionId.toString()}`,
      { headers: { Authorization: `Bearer ${otherOfficerToken}` } }
    );
    assert.equal(otherOfficerDetailRes.status, 403);

    const otherOfficerVisitRes = await requestJson(
      `/api/verification/applications/${institutionId.toString()}/visit`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${otherOfficerToken}` },
        body: JSON.stringify({
          appointmentDate: '2026-12-15',
          appointmentTime: '11:00 AM - 12:00 PM',
        }),
      }
    );
    assert.equal(otherOfficerVisitRes.status, 403);

    const otherOfficerDocRes = await requestJson(
      `/api/institutions/documents/${docId.toString()}/content`,
      { headers: { Authorization: `Bearer ${otherOfficerToken}` } }
    );
    assert.equal(otherOfficerDocRes.status, 403);

    // 5. Assigned Officer schedules physical visit
    const scheduleRes = await requestJson<{
      application: { verificationTracking: { visitStatus: string } };
    }>(`/api/verification/applications/${institutionId.toString()}/visit`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${officerToken}` },
      body: JSON.stringify({
        appointmentDate: '2026-12-15',
        appointmentTime: '10:30 AM - 12:00 PM',
        authorizedVisitNotes: 'Keep registration certificate ready.',
      }),
    });
    assert.equal(scheduleRes.status, 200);
    assert.equal(
      scheduleRes.body.data?.application.verificationTracking.visitStatus,
      'SCHEDULED'
    );

    // 6. Institution representative acknowledges & requests reschedule
    const ackRes = await requestJson<{
      institution: { verificationTracking: { visitAcknowledgedAt: string | null } };
    }>('/api/institutions/me/visit/acknowledge', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${repToken}` },
    });
    assert.equal(ackRes.status, 200);
    assert.ok(ackRes.body.data?.institution.verificationTracking.visitAcknowledgedAt);

    const reqRescheduleRes = await requestJson<{
      institution: { verificationTracking: { visitRescheduleRequested: boolean } };
    }>('/api/institutions/me/visit/reschedule', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${repToken}` },
      body: JSON.stringify({
        preferredDate: '2026-12-16',
        preferredTime: '3:00 PM - 4:30 PM',
        reason: 'Trustees meeting in morning hours.',
      }),
    });
    assert.equal(reqRescheduleRes.status, 200);
    assert.equal(
      reqRescheduleRes.body.data?.institution.verificationTracking
        .visitRescheduleRequested,
      true
    );

    // 7. Assigned Officer confirms reschedule -> RESCHEDULED, then submits Inspection Report -> COMPLETED
    const rescheduleConfirmRes = await requestJson<{
      application: { verificationTracking: { visitStatus: string } };
    }>(`/api/verification/applications/${institutionId.toString()}/visit`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${officerToken}` },
      body: JSON.stringify({
        appointmentDate: '2026-12-16',
        appointmentTime: '3:00 PM - 4:30 PM',
      }),
    });
    assert.equal(rescheduleConfirmRes.status, 200);
    assert.equal(
      rescheduleConfirmRes.body.data?.application.verificationTracking.visitStatus,
      'RESCHEDULED'
    );

    const reportRes = await requestJson<{
      application: {
        verificationTracking: {
          visitStatus: string;
          inspectionReportSubmitted: boolean;
          inspectionRecommendation: string | null;
        };
      };
    }>('/api/verification/inspection', {
      method: 'POST',
      headers: { Authorization: `Bearer ${officerToken}` },
      body: JSON.stringify({
        institutionId: institutionId.toString(),
        authorizedVisitNotes: 'All original records inspected on-site.',
        inspectionFindings:
          'Facility accommodates 40 residents cleanly with verified kitchen & trustee records.',
        inspectionRecommendation: 'APPROVE',
        internalReviewerNotes: 'Internal check passed cleanly.',
      }),
    });
    assert.equal(reportRes.status, 200);
    assert.equal(
      reportRes.body.data?.application.verificationTracking.visitStatus,
      'COMPLETED'
    );
    assert.equal(
      reportRes.body.data?.application.verificationTracking.inspectionReportSubmitted,
      true
    );
    assert.equal(
      reportRes.body.data?.application.verificationTracking.inspectionRecommendation,
      'APPROVE'
    );

    // Institution cannot reschedule once visit is COMPLETED (409)
    const blockedLateReschedule = await requestJson(
      '/api/institutions/me/visit/reschedule',
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${repToken}` },
        body: JSON.stringify({
          preferredDate: '2026-12-20',
          preferredTime: '11:00 AM',
          reason: 'Should fail after completion',
        }),
      }
    );
    assert.equal(blockedLateReschedule.status, 409);

    // 8. Admin REJECT without reason fails Zod 400, then Admin APPROVE succeeds 200
    const badRejectRes = await requestJson(
      `/api/verification/${institutionId.toString()}/decision`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ decision: 'REJECTED' }),
      }
    );
    assert.equal(badRejectRes.status, 400);

    const approveRes = await requestJson<{
      application: { verificationStatus: string };
    }>(`/api/verification/${institutionId.toString()}/decision`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision: 'APPROVED' }),
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data?.application.verificationStatus, 'APPROVED');
  });

  test('accept and confirm-receipt handle DIRECT_OFFER without modifying any Need reservation or fulfilment', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const contribId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId, 'APPROVED');

    const directDoc: StoredContributionDoc = {
      _id: contribId,
      donationKind: 'DIRECT_OFFER',
      institutionId,
      needId: null,
      needTitle: 'Winter Sweaters',
      itemName: 'Winter Sweaters',
      category: 'CLOTHING',
      description: 'Clean children sweaters for winter.',
      preferredDeliveryMethod: 'DELIVER_BY_DONOR',
      donorName: 'Priya Nair',
      sourceType: 'INDIVIDUAL',
      quantity: 12,
      unit: 'pieces',
      status: 'SUBMITTED',
      acceptedAt: null,
      rejectedAt: null,
      rejectionReason: null,
      receivedQuantity: null,
      receiptConfirmedAt: null,
      createdAt: new Date('2026-12-10T05:00:00.000Z'),
      updatedAt: new Date('2026-12-10T05:00:00.000Z'),
    };

    const reserveMock = mock.method(contributionStore, 'reserveNeedCapacityAtomic', async () => {
      throw new Error('reserveNeedCapacityAtomic must not run for DIRECT_OFFER');
    });
    const settleMock = mock.method(contributionStore, 'settleNeedOnReceipt', async () => {
      throw new Error('settleNeedOnReceipt must not run for DIRECT_OFFER');
    });

    mock.method(contributionStore, 'findById', async () => ({ ...directDoc }));
    mock.method(
      contributionStore,
      'transitionSubmittedStatus',
      async (params: { nextStatus: string }) => {
        directDoc.status = params.nextStatus;
        directDoc.acceptedAt = new Date();
        return { ...directDoc };
      }
    );

    const accRes = await requestJson<{
      contribution: { donationKind: string; itemName: string; status: string };
      linkedNeed: unknown;
    }>(`/api/institutions/contributions/${contribId.toString()}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(accRes.status, 200);
    assert.equal(accRes.body.data?.contribution.donationKind, 'DIRECT_OFFER');
    assert.equal(accRes.body.data?.contribution.status, 'ACCEPTED');
    assert.equal(accRes.body.data?.linkedNeed, null);
    assert.equal(reserveMock.mock.callCount(), 0);

    mock.method(contributionStore, 'findById', async () => ({ ...directDoc }));
    mock.method(
      contributionStore,
      'claimContributionForReceipt',
      async (params: { receivedQuantity: number }) => {
        directDoc.status = 'RECEIPT_CONFIRMED';
        directDoc.receivedQuantity = params.receivedQuantity;
        directDoc.receiptConfirmedAt = new Date();
        return { ...directDoc };
      }
    );

    const recRes = await requestJson<{
      contribution: { status: string; receivedQuantity: number };
      linkedNeed: unknown;
    }>(`/api/institutions/contributions/${contribId.toString()}/confirm-receipt`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        receivedQuantity: 12,
        receiptNotes: 'All 12 sweaters received in clean condition.',
      }),
    });

    assert.equal(recRes.status, 200);
    assert.equal(recRes.body.data?.contribution.status, 'RECEIPT_CONFIRMED');
    assert.equal(recRes.body.data?.contribution.receivedQuantity, 12);
    assert.equal(recRes.body.data?.linkedNeed, null);
    assert.equal(settleMock.mock.callCount(), 0);
  });

  test('Institution representative can safely re-upload a missing document and non-owners are blocked (403)', async () => {
    const ownerRepId = new Types.ObjectId();
    const otherRepId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const docId = new Types.ObjectId();
    const ownerToken = signTestJwt(ownerRepId.toString(), 'INSTITUTION_REPRESENTATIVE');
    const otherToken = signTestJwt(otherRepId.toString(), 'INSTITUTION_REPRESENTATIVE');

    mock.method(User, 'findById', (id: string) => ({
      select: async () => ({
        _id: new Types.ObjectId(id),
        name: 'Rep User',
        email: 'rep@inst.org',
        phone: '9876543210',
        role: 'INSTITUTION_REPRESENTATIVE',
        isActive: true,
      }),
    }));
    mock.method(InstitutionDocumentModel, 'findById', () => ({
      select: async () => ({
        _id: docId,
        ownerUserId: ownerRepId,
        institutionId: instId,
        category: 'REGISTRATION_CERTIFICATE',
        originalFileName: 'CN_new.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 54919,
        storageKey: 'missing-file-key.pdf',
      }),
    }));
    mock.method(Institution, 'findOne', async (filter: { representatives?: unknown }) => {
      if (String(filter.representatives) === ownerRepId.toString()) {
        return { _id: instId, verificationStatus: 'UNDER_REVIEW', isActive: true };
      }
      return null;
    });
    let updatedDocRecord: Record<string, unknown> | undefined;
    mock.method(
      InstitutionDocumentModel,
      'findByIdAndUpdate',
      async (_id: unknown, update: { $set: Record<string, unknown> }) => {
        updatedDocRecord = update.$set;
        return {
          _id: docId,
          category: 'REGISTRATION_CERTIFICATE',
          ...update.$set,
          createdAt: new Date(),
        };
      }
    );
    mock.method(Institution, 'updateOne', async () => ({ modifiedCount: 1 }));

    // Build multipart body with valid PDF
    const buildMultipartPdf = (fieldFile: Buffer) => {
      const boundary = '----hridayaReuploadBoundary';
      const head = Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="CN_new.pdf"\r\nContent-Type: application/pdf\r\n\r\n`,
        'utf8'
      );
      const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
      return {
        boundary,
        body: Buffer.concat([head, fieldFile, tail]),
      };
    };

    const { boundary, body } = buildMultipartPdf(VALID_PDF_BYTES);

    // Other institution representative is blocked (403)
    const forbiddenRes = await fetch(
      `${baseUrl}/api/institutions/documents/${docId.toString()}/reupload`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${otherToken}`,
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
        },
        body,
      }
    );
    assert.equal(forbiddenRes.status, 403);

    // Owning representative re-uploads valid PDF -> 200 and fileAvailable: true
    const okRes = await fetch(
      `${baseUrl}/api/institutions/documents/${docId.toString()}/reupload`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
        },
        body,
      }
    );
    assert.equal(okRes.status, 200);
    const okJson = (await okRes.json()) as {
      data?: { document: { originalFileName: string; fileAvailable?: boolean } };
    };
    assert.equal(okJson.data?.document.originalFileName, 'CN_new.pdf');
    assert.equal(okJson.data?.document.fileAvailable, true);
    assert.ok(typeof updatedDocRecord?.storageKey === 'string');
  });
});

describe('Scoped occasion decisions and contribution cancellation', () => {
  function mockApprovedAccount(repId: Types.ObjectId, institutionId: Types.ObjectId) {
    mock.method(User, 'findById', async () => ({
      _id: repId, name: 'Priya Nair', email: 'priya@example.org', phone: '9000000000',
      role: 'INSTITUTION_REPRESENTATIVE', isActive: true,
    }));
    mock.method(Institution, 'findOne', async () => ({
      _id: institutionId, name: 'Asha Kiran Home', institutionType: 'ORPHANAGE',
      verificationStatus: 'APPROVED', isActive: true,
    }));
  }

  test('institution decision updates the donor request and creates a donor notification', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const donorId = new Types.ObjectId();
    const occasionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId);
    const request = {
      _id: occasionId, donorId, donorName: 'Asha Rao', title: 'Birthday lunch',
      occasionCategory: 'BIRTHDAY', occasionDate: '2020-01-01', description: 'Lunch',
      contributionTypes: ['FOOD'], proposedActivities: [], itinerary: [], status: 'APPROVED',
      submittedAtLabel: '01 Jan 2020', institutionRemarks: undefined,
    };
    let decisionScope: Record<string, unknown> | null = null;
    mock.method(SpecialOccasionRequest, 'findOneAndUpdate', async (filter, update) => {
      decisionScope = filter as Record<string, unknown>;
      return { ...request, _id: filter._id, status: update.$set.status };
    });
    const notificationWrites: Array<Record<string, unknown>> = [];
    mock.method(Notification, 'findOneAndUpdate', async (_filter, update) => {
      notificationWrites.push(update.$setOnInsert as Record<string, unknown>);
      return null;
    });

    const response = await requestJson<{ occasionRequest: { status: string } }>(
      `/api/institutions/occasions/${occasionId.toString()}/decision`,
      { method: 'PATCH', headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ decision: 'APPROVED' }) }
    );
    assert.equal(response.status, 200);
    assert.equal(response.body.data?.occasionRequest.status, 'APPROVED');
    assert.equal(notificationWrites.length, 1);
    assert.equal(notificationWrites[0].recipientUserId, donorId);
    assert.match(String(notificationWrites[0].message), /accepted your request/);
    assert.equal(String(decisionScope?.institutionId), institutionId.toString());
  });

  test('cancels an eligible community contribution with community attribution and institution notification', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const donorId = new Types.ObjectId();
    const contributionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId);
    const contribution = {
      _id: contributionId, institutionId, donorId, donorName: 'Community Member',
      communityName: 'Greenwoods Residency', sourceType: 'COMMUNITY', needId: null,
      quantity: 4, unit: 'kg', itemName: 'Rice', status: 'SUBMITTED',
      receiptConfirmedAt: null,
    } as StoredContributionDoc;
    mock.method(contributionStore, 'findById', async () => contribution);
    mock.method(contributionStore, 'runInOptionalTransaction', async (work: (session?: unknown) => Promise<unknown>) => work());
    let expectedStatus = '';
    mock.method(contributionStore, 'cancelContributionAtomic', async (params: { expectedStatus: string }) => {
      expectedStatus = params.expectedStatus;
      return { ...contribution, status: 'CANCELLED' };
    });
    mock.method(contributionStore, 'findNeedById', async () => null);
    const notificationWrites: Array<Record<string, unknown>> = [];
    mock.method(Notification, 'findOneAndUpdate', async (_filter, update) => {
      notificationWrites.push(update.$setOnInsert as Record<string, unknown>);
      return null;
    });
    const institutionQuery = {
      select() { return this; },
      async lean() { return { representatives: [repId] }; },
    };
    mock.method(Institution, 'findById', () => institutionQuery);

    const response = await requestJson<{ contribution: { status: string } }>(
      `/api/institutions/contributions/${contributionId.toString()}/cancel`,
      { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(response.status, 200);
    assert.equal(response.body.data?.contribution.status, 'CANCELLED');
    assert.equal(expectedStatus, 'SUBMITTED');
    assert.ok(notificationWrites.some((item) => String(item.recipientUserId) === donorId.toString() && /Greenwoods Residency/.test(String(item.message))));
    assert.ok(notificationWrites.some((item) => /institution representatives/i.test(String(item.title)) || /cancelled/i.test(String(item.title))));
  });

  test('receipt-confirmed contributions cannot be cancelled', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const contributionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId);
    mock.method(contributionStore, 'findById', async () => ({
      _id: contributionId, institutionId, donorId: new Types.ObjectId(),
      donorName: 'Donor', quantity: 1, status: 'RECEIPT_CONFIRMED',
      receiptConfirmedAt: new Date(),
    } as StoredContributionDoc));
    const response = await requestJson(
      `/api/institutions/contributions/${contributionId.toString()}/cancel`,
      { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(response.status, 409);
    assert.equal(response.body.code, 'INVALID_CONTRIBUTION_TRANSITION');
  });

  test('cancelling an accepted contribution releases its reserved need quantity', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const contributionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId);
    const contribution = {
      _id: contributionId, institutionId, donorId: new Types.ObjectId(),
      donorName: 'Donor', needId, quantity: 3, unit: 'kg', status: 'ACCEPTED',
      receiptConfirmedAt: null,
    } as StoredContributionDoc;
    mock.method(contributionStore, 'findById', async () => contribution);
    mock.method(contributionStore, 'runInOptionalTransaction', async (work: (session?: unknown) => Promise<unknown>) => work());
    mock.method(contributionStore, 'cancelContributionAtomic', async () => ({ ...contribution, status: 'CANCELLED' }));
    let releasedQuantity = 0;
    mock.method(contributionStore, 'releaseNeedCapacityAtomic', async (params: { quantity: number }) => { releasedQuantity = params.quantity; });
    mock.method(contributionStore, 'findNeedById', async () => null);
    const response = await requestJson(
      `/api/institutions/contributions/${contributionId.toString()}/cancel`,
      { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(response.status, 200);
    assert.equal(releasedQuantity, 3);
  });

  test('loses an accept/cancel race when the conditional cancellation update no longer matches', async () => {
    const repId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const contributionId = new Types.ObjectId();
    const token = signTestJwt(repId.toString(), 'INSTITUTION_REPRESENTATIVE');
    mockApprovedAccount(repId, institutionId);
    mock.method(contributionStore, 'findById', async () => ({
      _id: contributionId, institutionId, donorId: new Types.ObjectId(),
      donorName: 'Donor', quantity: 1, status: 'SUBMITTED', receiptConfirmedAt: null,
    } as StoredContributionDoc));
    mock.method(contributionStore, 'runInOptionalTransaction', async (work: (session?: unknown) => Promise<unknown>) => work());
    mock.method(contributionStore, 'cancelContributionAtomic', async () => null);
    const response = await requestJson(
      `/api/institutions/contributions/${contributionId.toString()}/cancel`,
      { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(response.status, 409);
    assert.equal(response.body.code, 'INVALID_CONTRIBUTION_TRANSITION');
  });
});
