import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, before, describe } from 'node:test';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import mongoose, { Types } from 'mongoose';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { InspectionAssignment } from '../src/features/admin/a-inspection.models';
import { InstitutionDocumentModel } from '../src/features/institution/i-institution-document.model';
import { Institution } from '../src/models/institution.model';
import { Restaurant } from '../src/models/restaurant.model';
import { User, UserRole } from '../src/models/user.model';
import {
  PRIVATE_DOCUMENTS_BUCKET_NAME,
  deletePrivateBinary,
} from '../src/services/privateDocumentStorage.service';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const RUN_TAG = `qa-cross-device-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
const ISOLATED_DB_NAME = 'hridaya_test';

const VALID_PDF_BYTES = Buffer.from(
  '%PDF-1.5\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<<>>\n%%EOF\n'
);
const VALID_PDF_REPLACEMENT_BYTES = Buffer.from(
  '%PDF-1.6\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\ntrailer\n<<>>\n%%EOF\n'
);
const VALID_JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff,
  0xd9,
]);
const VALID_JPEG_REPLACEMENT_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe1, 0x00, 0x12, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0xff,
  0xd9,
]);

function signToken(userId: string, role: UserRole): string {
  const secret = process.env.JWT_SECRET || env.JWT_SECRET;
  return jwt.sign({ role }, secret, {
    subject: userId,
    expiresIn: '1h',
  });
}

describe('Cross-device GridFS private document storage & dashboard status enforcement (isolated hridaya_test DB)', () => {
  let server: http.Server | null = null;
  let baseUrl = '';
  let isolatedDiskDir = '';
  let previousUploadDir = '';
  let previousPrivateDir: string | undefined;
  let previousInstPrivateDir: string | undefined;
  let dbConnected = false;

  const createdUserIds: Types.ObjectId[] = [];
  const createdInstitutionIds: Types.ObjectId[] = [];
  const createdInstitutionDocIds: Types.ObjectId[] = [];
  const createdRestaurantIds: Types.ObjectId[] = [];
  const createdAssignmentIds: Types.ObjectId[] = [];
  const createdGridFsRefs: Array<{ gridFsFileId?: string; storageKey?: string }> = [];

  before(async () => {
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri) {
      return;
    }

    isolatedDiskDir = await fs.mkdtemp(
      path.join(os.tmpdir(), 'hridaya-gridfs-cross-device-')
    );
    previousUploadDir = env.UPLOAD_DIR;
    previousPrivateDir = process.env.PRIVATE_STORAGE_DIR;
    previousInstPrivateDir = process.env.INSTITUTION_PRIVATE_STORAGE_DIR;

    // Force server local storage configuration to an empty isolated temp dir
    // so zero tests can accidentally rely on pre-existing local disk files.
    env.UPLOAD_DIR = isolatedDiskDir;
    process.env.PRIVATE_STORAGE_DIR = isolatedDiskDir;
    process.env.INSTITUTION_PRIVATE_STORAGE_DIR = path.join(
      isolatedDiskDir,
      'institutions'
    );

    try {
      await mongoose.connect(uri, {
        dbName: ISOLATED_DB_NAME,
        serverSelectionTimeoutMS: 8000,
      });
      assert.equal(mongoose.connection.db?.databaseName, ISOLATED_DB_NAME);
      assert.notEqual(mongoose.connection.db?.databaseName, 'hridaya_db');
      dbConnected = true;
    } catch {
      dbConnected = false;
      return;
    }

    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server!.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
    }

    if (dbConnected && mongoose.connection.db?.databaseName === ISOLATED_DB_NAME) {
      await InspectionAssignment.deleteMany({ _id: { $in: createdAssignmentIds } }).catch(
        () => undefined
      );
      await InstitutionDocumentModel.deleteMany({
        _id: { $in: createdInstitutionDocIds },
      }).catch(() => undefined);
      await Institution.deleteMany({ _id: { $in: createdInstitutionIds } }).catch(
        () => undefined
      );
      await Restaurant.deleteMany({ _id: { $in: createdRestaurantIds } }).catch(
        () => undefined
      );
      await User.deleteMany({ _id: { $in: createdUserIds } }).catch(
        () => undefined
      );
      await Promise.all(
        createdGridFsRefs.map((ref) =>
          deletePrivateBinary(ref).catch(() => undefined)
        )
      );
      await mongoose.disconnect().catch(() => undefined);
    }

    env.UPLOAD_DIR = previousUploadDir;
    if (previousPrivateDir === undefined) {
      delete process.env.PRIVATE_STORAGE_DIR;
    } else {
      process.env.PRIVATE_STORAGE_DIR = previousPrivateDir;
    }
    if (previousInstPrivateDir === undefined) {
      delete process.env.INSTITUTION_PRIVATE_STORAGE_DIR;
    } else {
      process.env.INSTITUTION_PRIVATE_STORAGE_DIR = previousInstPrivateDir;
    }
    if (isolatedDiskDir) {
      await fs.rm(isolatedDiskDir, { recursive: true, force: true }).catch(() => undefined);
    }
  });

  test('Institution upload from Device A streams identically to Admin & assigned Field Officer on Device B via GridFS, rejects unauthorized roles, handles missing binary, and supports re-upload recovery', async (t) => {
    if (!dbConnected) {
      t.skip('Isolated hridaya_test MongoDB connection unavailable');
      return;
    }

    assert.equal(mongoose.connection.db?.databaseName, ISOLATED_DB_NAME);

    const passwordHash = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8uC6N4m5n8P8f7M9u9v6l5q4W8X9S2';
    const [instRep, adminUser, assignedOfficer, unassignedOfficer, donorUser] =
      await Promise.all([
        User.create({
          name: 'Inst Rep Device A',
          email: `${RUN_TAG}-instrep@example.com`,
          phone: '9845000001',
          passwordHash,
          role: 'INSTITUTION_REPRESENTATIVE',
          authProvider: 'LOCAL',
          isActive: true,
        }),
        User.create({
          name: 'Admin Device B',
          email: `${RUN_TAG}-admin@example.com`,
          phone: '9845000002',
          passwordHash,
          role: 'ADMIN',
          authProvider: 'LOCAL',
          isActive: true,
        }),
        User.create({
          name: 'Assigned Officer B',
          email: `${RUN_TAG}-fo1@example.com`,
          phone: '9845000003',
          passwordHash,
          role: 'VERIFICATION_OFFICER',
          authProvider: 'LOCAL',
          isActive: true,
        }),
        User.create({
          name: 'Unassigned Officer C',
          email: `${RUN_TAG}-fo2@example.com`,
          phone: '9845000004',
          passwordHash,
          role: 'VERIFICATION_OFFICER',
          authProvider: 'LOCAL',
          isActive: true,
        }),
        User.create({
          name: 'Donor Device C',
          email: `${RUN_TAG}-donor@example.com`,
          phone: '9845000005',
          passwordHash,
          role: 'DONOR',
          authProvider: 'LOCAL',
          isActive: true,
        }),
      ]);

    createdUserIds.push(
      instRep._id,
      adminUser._id,
      assignedOfficer._id,
      unassignedOfficer._id,
      donorUser._id
    );

    const instRepToken = signToken(instRep._id.toString(), 'INSTITUTION_REPRESENTATIVE');
    const adminToken = signToken(adminUser._id.toString(), 'ADMIN');
    const assignedFoToken = signToken(
      assignedOfficer._id.toString(),
      'VERIFICATION_OFFICER'
    );
    const unassignedFoToken = signToken(
      unassignedOfficer._id.toString(),
      'VERIFICATION_OFFICER'
    );
    const donorToken = signToken(donorUser._id.toString(), 'DONOR');

    // Device A uploads Institution PDF via HTTP multipart API
    const uploadForm = new FormData();
    uploadForm.append('category', 'REGISTRATION_CERTIFICATE');
    uploadForm.append(
      'file',
      new Blob([new Uint8Array(VALID_PDF_BYTES)], { type: 'application/pdf' }),
      'CN_new.pdf'
    );

    const uploadRes = await fetch(`${baseUrl}/api/institutions/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${instRepToken}` },
      body: uploadForm,
    });
    const uploadBody = (await uploadRes.json()) as {
      success: boolean;
      data?: { document?: { id: string; originalFileName: string } };
    };
    assert.equal(uploadRes.status, 201);
    assert.equal(uploadBody.success, true);
    const docId = uploadBody.data?.document?.id;
    assert.ok(docId);

    const docObjectId = new Types.ObjectId(docId);
    createdInstitutionDocIds.push(docObjectId);

    const storedMeta = await InstitutionDocumentModel.findById(docObjectId)
      .select('+storageKey +gridFsFileId')
      .lean();
    assert.ok(storedMeta);
    assert.equal(storedMeta.storageDriver, 'GRIDFS');
    assert.ok(storedMeta.gridFsFileId);
    createdGridFsRefs.push({
      storageKey: storedMeta.storageKey,
      gridFsFileId: storedMeta.gridFsFileId,
    });

    // Assert ZERO files were written to the local isolated disk directory
    const diskFilesAfterUpload = await fs.readdir(isolatedDiskDir);
    assert.equal(diskFilesAfterUpload.length, 0);

    // Create Institution linked to uploaded document & InspectionAssignment for Device B officer
    const institution = await Institution.create({
      name: `Hope Care ${RUN_TAG}`,
      institutionType: 'ORPHANAGE',
      registrationNumber: `REG/${RUN_TAG}`,
      description: 'Cross-device verification test home',
      contactEmail: `${RUN_TAG}-care@example.com`,
      contactPhone: '9845000099',
      residentCapacity: 40,
      address: {
        street: '10 Cross St',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        postalCode: '560001',
        country: 'India',
      },
      location: { area: 'Central' },
      representatives: [instRep._id],
      representativeProfile: {
        userId: instRep._id,
        designation: 'Director',
        contactPhone: '9845000001',
      },
      documents: [
        {
          documentId: docObjectId,
          category: 'REGISTRATION_CERTIFICATE',
          originalFileName: 'CN_new.pdf',
          mimeType: 'application/pdf',
          sizeBytes: VALID_PDF_BYTES.length,
          uploadedAt: new Date(),
        },
      ],
      declarationAccepted: true,
      declarationAcceptedAt: new Date(),
      verificationStatus: 'PENDING',
      isActive: true,
    });
    createdInstitutionIds.push(institution._id);

    await InstitutionDocumentModel.updateOne(
      { _id: docObjectId },
      { $set: { institutionId: institution._id } }
    );

    const assignment = await InspectionAssignment.create({
      institutionId: institution._id,
      officerId: assignedOfficer._id,
      assignedByAdminId: adminUser._id,
      assignedByAdminName: adminUser.name,
      visitNumber: 1,
      purpose: 'INITIAL_VERIFICATION',
      scheduledDate: new Date(Date.now() + 86_400_000),
      scheduledTimeSlot: '10:00 AM',
      status: 'ASSIGNED',
    });
    createdAssignmentIds.push(assignment._id);

    // Status enforcement: PENDING institution cannot open dashboard API (403)
    const pendingDashRes = await fetch(`${baseUrl}/api/institutions/dashboard`, {
      headers: { Authorization: `Bearer ${instRepToken}` },
    });
    assert.equal(pendingDashRes.status, 403);

    // Owner still accesses /api/institutions/me (200) and fileAvailable is true from GridFS
    const instMeRes = await fetch(`${baseUrl}/api/institutions/me`, {
      headers: { Authorization: `Bearer ${instRepToken}` },
    });
    const instMeBody = (await instMeRes.json()) as {
      data?: {
        institution?: {
          verificationStatus?: string;
          documents?: Array<{ id: string; fileAvailable?: boolean }>;
        };
      };
    };
    assert.equal(instMeRes.status, 200);
    assert.equal(instMeBody.data?.institution?.verificationStatus, 'PENDING');
    assert.equal(instMeBody.data?.institution?.documents?.[0]?.fileAvailable, true);

    // Device B (Admin) lists institutions and downloads exact PDF from GridFS
    const adminListRes = await fetch(`${baseUrl}/api/admin/institutions`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminListBody = (await adminListRes.json()) as {
      data?: {
        institutions?: Array<{
          id: string;
          documents?: Array<{ id: string; fileAvailable?: boolean }>;
        }>;
      };
    };
    assert.equal(adminListRes.status, 200);
    const matchedAdminInst = adminListBody.data?.institutions?.find(
      (i) => i.id === institution._id.toString()
    );
    assert.ok(matchedAdminInst);
    assert.equal(matchedAdminInst.documents?.[0]?.fileAvailable, true);

    const adminPdfRes = await fetch(
      `${baseUrl}/api/admin/institutions/${institution._id.toString()}/documents/${docId}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(adminPdfRes.status, 200);
    assert.equal(adminPdfRes.headers.get('content-type'), 'application/pdf');
    assert.equal(
      adminPdfRes.headers.get('content-disposition'),
      'inline; filename="CN_new.pdf"'
    );
    assert.equal(adminPdfRes.headers.get('x-content-type-options'), 'nosniff');
    const adminPdfBytes = Buffer.from(await adminPdfRes.arrayBuffer());
    assert.equal(adminPdfBytes.equals(VALID_PDF_BYTES), true);

    // Device B (Assigned Field Officer) retrieves exact PDF from GridFS
    const foDocRes = await fetch(
      `${baseUrl}/api/field-officer/assignments/${assignment._id.toString()}/documents/${docId}`,
      { headers: { Authorization: `Bearer ${assignedFoToken}` } }
    );
    assert.equal(foDocRes.status, 200);
    assert.equal(foDocRes.headers.get('content-type'), 'application/pdf');
    assert.equal(
      Buffer.from(await foDocRes.arrayBuffer()).equals(VALID_PDF_BYTES),
      true
    );

    // Security rejections: Unassigned Field Officer (403), Donor (403), Unauthenticated (401)
    const [unauthRes, donorRes, unassignedFoAdminRes, unassignedFoDocRes] =
      await Promise.all([
        fetch(
          `${baseUrl}/api/admin/institutions/${institution._id.toString()}/documents/${docId}`
        ),
        fetch(
          `${baseUrl}/api/institutions/documents/${docId}/content`,
          { headers: { Authorization: `Bearer ${donorToken}` } }
        ),
        fetch(
          `${baseUrl}/api/admin/institutions/${institution._id.toString()}/documents/${docId}`,
          { headers: { Authorization: `Bearer ${unassignedFoToken}` } }
        ),
        fetch(
          `${baseUrl}/api/field-officer/assignments/${assignment._id.toString()}/documents/${docId}`,
          { headers: { Authorization: `Bearer ${unassignedFoToken}` } }
        ),
      ]);
    assert.equal(unauthRes.status, 401);
    assert.equal(donorRes.status, 403);
    assert.equal(unassignedFoAdminRes.status, 403);
    assert.equal(unassignedFoDocRes.status, 403);

    // Simulate missing binary in GridFS: delete GridFS object while keeping metadata
    const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db!, {
      bucketName: PRIVATE_DOCUMENTS_BUCKET_NAME,
    });
    await bucket.delete(new Types.ObjectId(storedMeta.gridFsFileId));

    const missingRes = await fetch(
      `${baseUrl}/api/admin/institutions/${institution._id.toString()}/documents/${docId}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const missingBody = (await missingRes.json()) as { code?: string };
    assert.equal(missingRes.status, 404);
    assert.equal(missingBody.code, 'DOCUMENT_FILE_MISSING');

    // Re-upload recovery on Device A restores availability for Device B
    const reuploadForm = new FormData();
    reuploadForm.append(
      'file',
      new Blob([new Uint8Array(VALID_PDF_REPLACEMENT_BYTES)], {
        type: 'application/pdf',
      }),
      'CN_recovered.pdf'
    );
    const reuploadRes = await fetch(
      `${baseUrl}/api/institutions/documents/${docId}/reupload`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${instRepToken}` },
        body: reuploadForm,
      }
    );
    assert.equal(reuploadRes.status, 200);

    const updatedMeta = await InstitutionDocumentModel.findById(docObjectId)
      .select('+storageKey +gridFsFileId')
      .lean();
    if (updatedMeta) {
      createdGridFsRefs.push({
        storageKey: updatedMeta.storageKey,
        gridFsFileId: updatedMeta.gridFsFileId,
      });
    }

    const recoveredRes = await fetch(
      `${baseUrl}/api/admin/institutions/${institution._id.toString()}/documents/${docId}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(recoveredRes.status, 200);
    assert.equal(
      Buffer.from(await recoveredRes.arrayBuffer()).equals(VALID_PDF_REPLACEMENT_BYTES),
      true
    );

    // Reject vs Approve Institution dashboard gate check
    await Institution.updateOne(
      { _id: institution._id },
      { $set: { verificationStatus: 'REJECTED', rejectionReason: 'Test reject' } }
    );
    const rejectedDashRes = await fetch(`${baseUrl}/api/institutions/dashboard`, {
      headers: { Authorization: `Bearer ${instRepToken}` },
    });
    assert.equal(rejectedDashRes.status, 403);

    await Institution.updateOne(
      { _id: institution._id },
      { $set: { verificationStatus: 'APPROVED' } }
    );
    const approvedDashRes = await fetch(`${baseUrl}/api/institutions/dashboard`, {
      headers: { Authorization: `Bearer ${instRepToken}` },
    });
    assert.equal(approvedDashRes.status, 200);
  });

  test('Restaurant upload from Device A streams identically to Admin & Owner on Device B via GridFS, recovers missing fssai.jpeg via re-upload, and enforces all Restaurant status gates', async (t) => {
    if (!dbConnected) {
      t.skip('Isolated hridaya_test MongoDB connection unavailable');
      return;
    }

    const adminUser = await User.create({
      name: 'Restaurant Admin B',
      email: `${RUN_TAG}-restadmin@example.com`,
      phone: '9845000010',
      passwordHash: '$2b$10$CwTycUXWue0Thq9StjUM0uJ8uC6N4m5n8P8f7M9u9v6l5q4W8X9S2',
      role: 'ADMIN',
      authProvider: 'LOCAL',
      isActive: true,
    });
    createdUserIds.push(adminUser._id);
    const adminToken = signToken(adminUser._id.toString(), 'ADMIN');

    // Device A signs up Restaurant & uploads fssai.pdf + owner.jpg via HTTP multipart
    const signupForm = new FormData();
    signupForm.append('name', 'Kitchen Owner A');
    signupForm.append('email', `${RUN_TAG}-kitchen@example.com`);
    signupForm.append('phone', '9845000011');
    signupForm.append('password', 'StrongPass123');
    signupForm.append('role', 'RESTAURANT_REPRESENTATIVE');
    signupForm.append('restaurantName', `Spice Garden ${RUN_TAG}`);
    signupForm.append('businessType', 'Restaurant');
    signupForm.append('ownerName', 'Kitchen Owner A');
    signupForm.append('numberOfOutlets', '1');
    signupForm.append('ownerFullName', 'Kitchen Owner A');
    signupForm.append('mobileNumber', '9845000011');
    signupForm.append('doorNumber', '101');
    signupForm.append('street', 'Residency Road');
    signupForm.append('city', 'Bengaluru');
    signupForm.append('district', 'Bengaluru Urban');
    signupForm.append('state', 'Karnataka');
    signupForm.append('pinCode', '560025');
    signupForm.append('fssaiNumber', `${Date.now()}1`.slice(0, 14));
    signupForm.append('fssaiCategory', 'State Licence');
    signupForm.append(
      'fssaiCertificate',
      new Blob([new Uint8Array(VALID_PDF_BYTES)], { type: 'application/pdf' }),
      'fssai-cert.pdf'
    );
    signupForm.append(
      'ownerIdentityProof',
      new Blob([new Uint8Array(VALID_JPEG_BYTES)], { type: 'image/jpeg' }),
      'fssai.jpeg'
    );

    const signupRes = await fetch(`${baseUrl}/api/auth/register/restaurant`, {
      method: 'POST',
      body: signupForm,
    });
    const signupBody = (await signupRes.json()) as {
      success: boolean;
      data?: {
        user: { id: string };
        restaurant: { id: string; applicationStatus: string };
      };
    };
    assert.equal(signupRes.status, 201);
    assert.equal(signupBody.success, true);

    const ownerId = signupBody.data!.user.id;
    const restaurantId = signupBody.data!.restaurant.id;
    await User.updateOne(
      { _id: ownerId },
      { $set: { emailVerified: true, emailOtpVerified: true } }
    );
    createdUserIds.push(new Types.ObjectId(ownerId));
    createdRestaurantIds.push(new Types.ObjectId(restaurantId));

    const ownerToken = signToken(ownerId, 'RESTAURANT_REPRESENTATIVE');

    const restDoc = await Restaurant.findById(restaurantId)
      .select('+privateDocuments')
      .lean();
    assert.ok(restDoc?.privateDocuments?.fssaiCertificate?.gridFsFileId);
    assert.ok(restDoc?.privateDocuments?.ownerIdentityProof?.gridFsFileId);
    assert.equal(restDoc.privateDocuments.fssaiCertificate.storageDriver, 'GRIDFS');
    assert.equal(restDoc.privateDocuments.ownerIdentityProof.storageDriver, 'GRIDFS');
    createdGridFsRefs.push(
      {
        storageKey: restDoc.privateDocuments.fssaiCertificate.storageKey,
        gridFsFileId: restDoc.privateDocuments.fssaiCertificate.gridFsFileId,
      },
      {
        storageKey: restDoc.privateDocuments.ownerIdentityProof.storageKey,
        gridFsFileId: restDoc.privateDocuments.ownerIdentityProof.gridFsFileId,
      }
    );

    // Ensure ZERO files wrote to local isolated disk dir
    const diskEntries = await fs.readdir(isolatedDiskDir);
    assert.equal(diskEntries.length, 0);

    // Pending (SUBMITTED) Restaurant blocked from dashboard-access and operational /food-offers APIs (403)
    const [pendingAccess, pendingOffers, pendingNeeds] = await Promise.all([
      fetch(`${baseUrl}/api/restaurants/dashboard-access`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
      fetch(`${baseUrl}/api/food-offers/mine`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
      fetch(`${baseUrl}/api/food-offers/matching-needs`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
    ]);
    assert.equal(pendingAccess.status, 403);
    assert.equal(pendingOffers.status, 403);
    assert.equal(pendingNeeds.status, 403);

    // Owner status endpoint returns 200 with fileAvailable: true
    const restMeRes = await fetch(`${baseUrl}/api/restaurants/me`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const restMeBody = (await restMeRes.json()) as {
      data?: {
        restaurant?: {
          applicationStatus?: string;
          documents?: Array<{ documentId: string; fileAvailable: boolean }>;
        };
      };
    };
    assert.equal(restMeRes.status, 200);
    assert.equal(restMeBody.data?.restaurant?.applicationStatus, 'SUBMITTED');
    assert.equal(restMeBody.data?.restaurant?.documents?.length, 2);
    assert.equal(restMeBody.data?.restaurant?.documents?.[0]?.fileAvailable, true);
    assert.equal(restMeBody.data?.restaurant?.documents?.[1]?.fileAvailable, true);

    const fssaiDocId = restDoc.privateDocuments.fssaiCertificate.documentId;
    const idDocId = restDoc.privateDocuments.ownerIdentityProof.documentId;

    // Device B (Admin) streams both PDF and JPEG from GridFS cleanly
    const [adminFssaiRes, adminJpegRes, ownerJpegRes] = await Promise.all([
      fetch(
        `${baseUrl}/api/admin/restaurants/${restaurantId}/documents/${fssaiDocId}`,
        { headers: { Authorization: `Bearer ${adminToken}` } }
      ),
      fetch(
        `${baseUrl}/api/restaurants/${restaurantId}/documents/${idDocId}`,
        { headers: { Authorization: `Bearer ${adminToken}` } }
      ),
      fetch(`${baseUrl}/api/restaurants/me/documents/${idDocId}`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
    ]);

    assert.equal(adminFssaiRes.status, 200);
    assert.equal(adminFssaiRes.headers.get('content-type'), 'application/pdf');
    assert.equal(
      adminFssaiRes.headers.get('content-disposition'),
      'inline; filename="fssai-cert.pdf"'
    );
    assert.equal(
      Buffer.from(await adminFssaiRes.arrayBuffer()).equals(VALID_PDF_BYTES),
      true
    );

    assert.equal(adminJpegRes.status, 200);
    assert.equal(adminJpegRes.headers.get('content-type'), 'image/jpeg');
    assert.equal(
      adminJpegRes.headers.get('content-disposition'),
      'inline; filename="fssai.jpeg"'
    );
    assert.equal(
      Buffer.from(await adminJpegRes.arrayBuffer()).equals(VALID_JPEG_BYTES),
      true
    );

    assert.equal(ownerJpegRes.status, 200);
    assert.equal(
      Buffer.from(await ownerJpegRes.arrayBuffer()).equals(VALID_JPEG_BYTES),
      true
    );

    // Simulate missing binary in GridFS (like fssai.jpeg uploaded on another host before GridFS)
    const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db!, {
      bucketName: PRIVATE_DOCUMENTS_BUCKET_NAME,
    });
    await bucket.delete(
      new Types.ObjectId(restDoc.privateDocuments.ownerIdentityProof.gridFsFileId)
    );

    const missingRestRes = await fetch(
      `${baseUrl}/api/admin/restaurants/${restaurantId}/documents/${idDocId}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const missingRestBody = (await missingRestRes.json()) as { code?: string };
    assert.equal(missingRestRes.status, 404);
    assert.equal(missingRestBody.code, 'DOCUMENT_FILE_MISSING');

    // Device B admin list accurately flags missing document as fileAvailable: false
    const adminRestListRes = await fetch(`${baseUrl}/api/admin/restaurants`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminRestListBody = (await adminRestListRes.json()) as {
      data?: {
        restaurants?: Array<{
          id: string;
          privateDocuments?: Array<{ id: string; fileAvailable?: boolean }>;
        }>;
      };
    };
    const listedRest = adminRestListBody.data?.restaurants?.find(
      (r) => r.id === restaurantId
    );
    assert.ok(listedRest);
    const missingSlot = listedRest.privateDocuments?.find((d) => d.id === idDocId);
    const presentSlot = listedRest.privateDocuments?.find((d) => d.id === fssaiDocId);
    assert.equal(missingSlot?.fileAvailable, false);
    assert.equal(presentSlot?.fileAvailable, true);

    // Owner on Device A re-uploads replacement JPEG -> Device B retrieves replacement
    const reuploadRestForm = new FormData();
    reuploadRestForm.append(
      'file',
      new Blob([new Uint8Array(VALID_JPEG_REPLACEMENT_BYTES)], {
        type: 'image/jpeg',
      }),
      'fssai-recovered.jpeg'
    );
    const reuploadRestRes = await fetch(
      `${baseUrl}/api/restaurants/me/documents/${idDocId}/reupload`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: reuploadRestForm,
      }
    );
    const reuploadRestBody = (await reuploadRestRes.json()) as {
      data?: {
        restaurant?: {
          documents?: Array<{ documentId: string; fileAvailable: boolean }>;
        };
      };
    };
    assert.equal(reuploadRestRes.status, 200);
    const updatedDocItem = reuploadRestBody.data?.restaurant?.documents?.find(
      (d) => d.documentId === idDocId
    );
    assert.equal(updatedDocItem?.fileAvailable, true);

    const updatedRestDoc = await Restaurant.findById(restaurantId)
      .select('+privateDocuments')
      .lean();
    if (updatedRestDoc?.privateDocuments?.ownerIdentityProof) {
      createdGridFsRefs.push({
        storageKey: updatedRestDoc.privateDocuments.ownerIdentityProof.storageKey,
        gridFsFileId:
          updatedRestDoc.privateDocuments.ownerIdentityProof.gridFsFileId,
      });
    }

    const adminRecoveredJpeg = await fetch(
      `${baseUrl}/api/admin/restaurants/${restaurantId}/documents/${idDocId}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(adminRecoveredJpeg.status, 200);
    assert.equal(
      Buffer.from(await adminRecoveredJpeg.arrayBuffer()).equals(
        VALID_JPEG_REPLACEMENT_BYTES
      ),
      true
    );

    // Rejected vs Approved Restaurant operational gates
    await Restaurant.updateOne(
      { _id: restaurantId },
      { $set: { applicationStatus: 'REJECTED', rejectionReason: 'Expired licence' } }
    );
    const rejectedOffersRes = await fetch(`${baseUrl}/api/food-offers/mine`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(rejectedOffersRes.status, 403);

    await Restaurant.updateOne(
      { _id: restaurantId },
      { $set: { applicationStatus: 'APPROVED' } }
    );
    const [approvedAccess, approvedOffers] = await Promise.all([
      fetch(`${baseUrl}/api/restaurants/dashboard-access`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
      fetch(`${baseUrl}/api/food-offers/mine`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
    ]);
    assert.equal(approvedAccess.status, 200);
    assert.equal(approvedOffers.status, 200);
  });
});
