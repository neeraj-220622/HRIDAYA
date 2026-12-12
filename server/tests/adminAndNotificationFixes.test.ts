import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

const tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hridaya-admin-fix-test-'));

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';
process.env.FRONTEND_URL ||= 'http://localhost:5173';
process.env.FIELD_OFFICER_URL ||= 'http://localhost:5175';
process.env.INSTITUTION_PRIVATE_STORAGE_DIR = tempStorageDir;
process.env.PRIVATE_STORAGE_DIR = tempStorageDir;

import { createApp } from '../src/app';
import {
  AdminAuditLog,
  InspectionAssignment,
  InspectionReport,
} from '../src/features/admin/a-inspection.models';
import { InstitutionDocumentModel } from '../src/features/institution/i-institution-document.model';
import { NeedModel } from '../src/features/institution/i-need.model';
import { Notification } from '../src/features/notifications/notification.model';
import { FoodOffer } from '../src/features/restaurant/r-food-offer.model';
import { createFoodOffer, publishRestaurantDraftOffer } from '../src/features/restaurant/r-food-offer.service';
import { Institution } from '../src/models/institution.model';
import { Restaurant } from '../src/models/restaurant.model';
import { User, UserRole } from '../src/models/user.model';

const app = createApp();
let server: http.Server;
let baseUrl: string;

function makeToken(userId: Types.ObjectId, role: UserRole): string {
  return jwt.sign({ role }, process.env.JWT_SECRET!, {
    subject: userId.toString(),
    expiresIn: '1d',
  });
}

function mockQueryResult<T>(value: T) {
  const query: Record<string, unknown> = {
    select: () => query,
    sort: () => query,
    limit: () => query,
    lean: () => Promise.resolve(value),
    then: (
      onFulfilled?: (val: T) => unknown,
      onRejected?: (reason: unknown) => unknown
    ) => Promise.resolve(value).then(onFulfilled, onRejected),
  };
  return query;
}

async function requestJson(
  method: string,
  urlPath: string,
  options?: { token?: string; body?: unknown }
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body };
}

describe('Admin & Notification Fixes', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempStorageDir, { recursive: true, force: true });
  });

  afterEach(() => {
    mock.restoreAll();
  });

  test('1. Admin approving a restaurant preserves privateDocuments and accurate fileAvailable status', async () => {
    const adminId = new Types.ObjectId();
    const restId = new Types.ObjectId();
    const fssaiGridId = new Types.ObjectId().toString();
    const ownerGridId = new Types.ObjectId().toString();

    const privateDocsPayload = {
      fssaiCertificate: {
        documentId: 'doc-fssai-1',
        storageKey: 'rest-fssai-1.pdf',
        storageDriver: 'GRIDFS',
        gridFsFileId: fssaiGridId,
        originalName: 'fssai.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 12345,
      },
      ownerIdentityProof: {
        documentId: 'doc-owner-1',
        storageKey: 'rest-owner-1.png',
        storageDriver: 'GRIDFS',
        gridFsFileId: ownerGridId,
        originalName: 'owner-id.png',
        mimeType: 'image/png',
        sizeBytes: 23456,
      },
    };

    const restRecord: Record<string, unknown> = {
      _id: restId,
      userId: new Types.ObjectId(),
      restaurantName: 'Spice Garden',
      businessType: 'RESTAURANT',
      ownerName: 'Ramesh',
      ownerFullName: 'Ramesh Kumar',
      mobileNumber: '9876543210',
      addressLine: '12 MG Road',
      city: 'Hyderabad',
      district: 'Hyderabad',
      state: 'Telangana',
      pinCode: '500001',
      fssaiNumber: '12345678901234',
      fssaiCategory: 'STATE',
      fssaiCertificateDocumentId: 'doc-fssai-1',
      ownerIdentityDocumentId: 'doc-owner-1',
      privateDocuments: privateDocsPayload,
      applicationStatus: 'SUBMITTED',
      submittedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async () => restRecord,
      // Simulate Mongoose stripPrivateDocuments transform on toObject()
      toObject: () => ({
        ...restRecord,
        privateDocuments: undefined,
      }),
    };

    let selectArg = '';
    let findByIdCalls = 0;
    mock.method(Restaurant, 'findById', () => {
      findByIdCalls += 1;
      const q: Record<string, unknown> = {
        select: (arg: string) => {
          selectArg = arg;
          return q;
        },
        lean: () => Promise.resolve({ ...restRecord, privateDocuments: privateDocsPayload }),
        then: (
          onFulfilled?: (val: unknown) => unknown,
          onRejected?: (err: unknown) => unknown
        ) => Promise.resolve(restRecord).then(onFulfilled, onRejected),
      };
      return q;
    });

    mock.method(User, 'findById', (id: unknown) => {
      if (String(id) === adminId.toString()) {
        return mockQueryResult({
          _id: adminId,
          name: 'Admin User',
          role: 'ADMIN',
          isActive: true,
        });
      }
      return mockQueryResult(null);
    });

    fs.writeFileSync(path.join(tempStorageDir, 'rest-fssai-1.pdf'), '%PDF-1.4\n%fssai\n');
    fs.writeFileSync(path.join(tempStorageDir, 'rest-owner-1.png'), 'PNGDATA');

    mock.method(AdminAuditLog, 'create', async () => ({ _id: new Types.ObjectId() }));
    mock.method(AdminAuditLog, 'find', () => mockQueryResult([]));

    const res = await requestJson(
      'PATCH',
      `/api/admin/restaurants/${restId.toString()}/decision`,
      {
        token: makeToken(adminId, 'ADMIN'),
        body: { decision: 'APPROVED', remarks: 'FSSAI verified' },
      }
    );

    assert.equal(res.status, 200);
    assert.equal(findByIdCalls, 2);
    assert.equal(selectArg, '+privateDocuments');

    const restaurant = (res.body.data as { restaurant: Record<string, unknown> }).restaurant;
    assert.equal(restaurant.applicationStatus, 'APPROVED');
    const docs = restaurant.privateDocuments as Array<{
      id: string;
      originalFileName: string;
      fileAvailable: boolean;
    }>;
    assert.equal(docs.length, 2);
    assert.equal(docs[0].originalFileName, 'fssai.pdf');
    assert.equal(docs[0].fileAvailable, true);
    assert.equal(docs[1].originalFileName, 'owner-id.png');
    assert.equal(docs[1].fileAvailable, true);
  });

  test('2a. Admin cannot approve an institution before its inspection report is generated (API guard)', async () => {
    const adminId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    let saveCalled = false;

    const instRecord: Record<string, unknown> = {
      _id: instId,
      name: 'Hope Orphanage',
      verificationStatus: 'UNDER_REVIEW',
      save: async () => {
        saveCalled = true;
        return instRecord;
      },
    };

    mock.method(User, 'findById', () =>
      mockQueryResult({
        _id: adminId,
        name: 'Admin User',
        role: 'ADMIN',
        isActive: true,
      })
    );
    mock.method(Institution, 'findById', () => mockQueryResult(instRecord));
    mock.method(InspectionReport, 'findOne', () =>
      mockQueryResult(null)
    );

    const res = await requestJson(
      'PATCH',
      `/api/admin/institutions/${instId.toString()}/decision`,
      {
        token: makeToken(adminId, 'ADMIN'),
        body: { decision: 'APPROVED', remarks: 'Trying early approval' },
      }
    );

    assert.equal(res.status, 400);
    assert.equal(saveCalled, false);
    assert.match(
      String(res.body.message ?? ''),
      /inspection report has been generated/i
    );
  });

  test('2b. Admin can approve an institution once its inspection report exists', async () => {
    const adminId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const officerId = new Types.ObjectId();

    const instRecord: Record<string, unknown> = {
      _id: instId,
      name: 'Hope Orphanage',
      institutionType: 'ORPHANAGE',
      verificationStatus: 'UNDER_REVIEW',
      verificationTracking: {},
      representatives: [],
      documents: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async () => instRecord,
    };

    mock.method(User, 'findById', () =>
      mockQueryResult({
        _id: adminId,
        name: 'Admin User',
        role: 'ADMIN',
        isActive: true,
      })
    );
    mock.method(User, 'find', () => mockQueryResult([]));
    mock.method(Institution, 'findById', () => mockQueryResult(instRecord));
    mock.method(InstitutionDocumentModel, 'find', () => mockQueryResult([]));
    mock.method(InspectionReport, 'updateMany', async () => ({ modifiedCount: 1 }));
    mock.method(InspectionReport, 'findOne', () =>
      mockQueryResult({ _id: new Types.ObjectId(), officerId })
    );
    mock.method(InspectionReport, 'find', () => mockQueryResult([]));
    mock.method(InspectionAssignment, 'findOne', () => mockQueryResult(null));
    mock.method(InspectionAssignment, 'find', () => mockQueryResult([]));
    mock.method(AdminAuditLog, 'create', async () => ({ _id: new Types.ObjectId() }));
    mock.method(AdminAuditLog, 'find', () => mockQueryResult([]));

    const res = await requestJson(
      'PATCH',
      `/api/admin/institutions/${instId.toString()}/decision`,
      {
        token: makeToken(adminId, 'ADMIN'),
        body: { decision: 'APPROVED', remarks: 'Report reviewed and approved' },
      }
    );

    assert.equal(res.status, 200);
    assert.equal(instRecord.verificationStatus, 'APPROVED');
  });

  test('3. Confirmed restaurant donation notifies the targeted institution with deduplicating eventKey', async () => {
    const restUserId = new Types.ObjectId();
    const restId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const instRepId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const needItemId = new Types.ObjectId();
    const offerId = new Types.ObjectId();

    mock.method(Restaurant, 'findOne', () =>
      mockQueryResult({
        _id: restId,
        userId: restUserId,
        restaurantName: 'Green Leaf Kitchen',
        applicationStatus: 'APPROVED',
        addressLine: '44 Park St',
        city: 'Hyderabad',
        state: 'Telangana',
      })
    );
    mock.method(NeedModel, 'findById', () =>
      mockQueryResult({
        _id: needId,
        institutionId: instId,
        institutionName: 'Hope Orphanage',
        status: 'ACTIVE',
        requestAudience: 'ANY_ELIGIBLE_RESTAURANT',
        items: [
          {
            _id: needItemId,
            category: 'FOOD',
            name: 'Cooked Rice Meals',
            status: 'ACTIVE',
          },
        ],
      })
    );
    mock.method(Institution, 'findById', () =>
      mockQueryResult({
        _id: instId,
        name: 'Hope Orphanage',
        verificationStatus: 'APPROVED',
        isActive: true,
        representatives: [instRepId],
      })
    );
    mock.method(FoodOffer, 'findOne', () => mockQueryResult(null));

    const createdOfferDoc: Record<string, unknown> = {
      _id: offerId,
      restaurantId: restId,
      restaurantUserId: restUserId,
      restaurantName: 'Green Leaf Kitchen',
      itemName: 'Veg Pulao Meals',
      foodCategory: 'COOKED_MEALS',
      quantity: 30,
      allocatedQuantity: 0,
      remainingQuantity: 30,
      unit: 'MEALS',
      description: 'Freshly prepared veg pulao',
      preparedAt: new Date(Date.now() - 30 * 60 * 1000),
      availableUntil: new Date(Date.now() + 4 * 60 * 60 * 1000),
      storageType: 'HOT_HELD',
      storageTemperatureCelsius: 65,
      sealedPackaging: true,
      markedUnsafe: false,
      pickupAddress: '44 Park St, Hyderabad',
      preferredDeliveryMethod: 'INSTITUTION_PICKUP',
      targetNeedId: needId,
      targetNeedItemId: needItemId,
      targetInstitutionId: instId,
      targetInstitutionName: 'Hope Orphanage',
      eligibilityStatus: 'ELIGIBLE',
      ineligibilityReasons: [],
      eligibilityRuleChecks: [],
      offerStatus: 'PUBLISHED',
      acceptedQuantity: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    let offerPersisted = false;
    mock.method(FoodOffer, 'create', async () => {
      offerPersisted = true;
      return createdOfferDoc;
    });

    const notificationCalls: Array<{
      filter: Record<string, unknown>;
      insert: Record<string, unknown>;
    }> = [];
    mock.method(
      Notification,
      'findOneAndUpdate',
      async (
        filter: Record<string, unknown>,
        update: { $setOnInsert: Record<string, unknown> }
      ) => {
        assert.equal(offerPersisted, true, 'Notification must only fire after offer persistence');
        const insert = update.$setOnInsert ?? {};
        notificationCalls.push({ filter, insert });
        return {
          _id: new Types.ObjectId(),
          recipientUserId: filter.recipientUserId,
          eventKey: filter.eventKey,
          ...insert,
          createdAt: new Date(),
        };
      }
    );

    const result = await createFoodOffer({
      userId: restUserId.toString(),
      input: {
        itemName: 'Veg Pulao Meals',
        foodCategory: 'COOKED_MEALS',
        quantity: 30,
        unit: 'MEALS',
        description: 'Freshly prepared veg pulao',
        preparedAt: new Date(Date.now() - 30 * 60 * 1000),
        availableUntil: new Date(Date.now() + 4 * 60 * 60 * 1000),
        storageType: 'HOT_HELD',
        storageTemperatureCelsius: 65,
        sealedPackaging: true,
        markedUnsafe: false,
        preferredDeliveryMethod: 'INSTITUTION_PICKUP',
        targetNeedId: needId.toString(),
        targetNeedItemId: needItemId.toString(),
        targetInstitutionId: instId.toString(),
        saveAsDraft: false,
      },
    });

    assert.equal(result.offer.offerStatus, 'PUBLISHED');
    assert.equal(notificationCalls.length, 1);
    assert.equal(String(notificationCalls[0].filter.recipientUserId), instRepId.toString());
    assert.equal(notificationCalls[0].insert.eventType, 'FOOD_OFFER_SUBMITTED');
    assert.equal(String(notificationCalls[0].insert.relatedOfferId), offerId.toString());
    assert.equal(String(notificationCalls[0].insert.relatedInstitutionId), instId.toString());
    assert.equal(String(notificationCalls[0].insert.relatedRequestId), needId.toString());
    assert.equal(notificationCalls[0].insert.destinationPath, '/institution/offers');
    assert.equal(
      notificationCalls[0].filter.eventKey,
      `offer-submitted-${offerId.toString()}-${instRepId.toString()}`
    );

    // Also verify publishRestaurantDraftOffer fires with the same deduplicating eventKey
    const draftOffer = {
      ...createdOfferDoc,
      offerStatus: 'DRAFT',
      save: async () => draftOffer,
    };
    mock.method(FoodOffer, 'findById', () => mockQueryResult(draftOffer));
    await publishRestaurantDraftOffer(restUserId.toString(), offerId.toString());
    assert.equal(notificationCalls.length, 2);
    assert.equal(
      notificationCalls[1].filter.eventKey,
      notificationCalls[0].filter.eventKey,
      'eventKey must be identical so MongoDB unique index prevents duplicate notifications'
    );
  });
});
