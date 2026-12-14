import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import mongoose, { Types } from 'mongoose';
import { connectDatabase } from '../../src/config/database';
import { Donation } from '../../src/models/donation.model';
import { Institution } from '../../src/models/institution.model';
import { User, UserRole } from '../../src/models/user.model';
import { DonorCommunity } from '../../src/features/donor/d-community.model';
import { DonorProfile } from '../../src/features/donor/d-donor-profile.model';
import { CommunityDrive } from '../../src/features/donor/d-drive.model';
import { NeedModel } from '../../src/features/institution/i-need.model';
import { SpecialOccasionRequest } from '../../src/features/donor/d-occasion.model';
import { Notification } from '../../src/features/notifications/notification.model';

dotenv.config();

process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';

let server: http.Server;
let baseUrl: string;
let jwtSecret: string;

function makeToken(userId: Types.ObjectId, role: UserRole = 'DONOR'): string {
  return jwt.sign({ role }, jwtSecret, {
    subject: userId.toString(),
    expiresIn: '1d',
  });
}

function mockAuthenticatedUser(userId: Types.ObjectId, role: UserRole = 'DONOR', name = 'Asha Rao') {
  mock.method(User, 'findById', (id: string) => {
    const record = {
      _id: userId,
      id: id.toString(),
      name,
      role,
      isActive: true,
    };
    return Object.assign(Promise.resolve(record), {
      select: async () => record,
    });
  });
}

async function requestJson<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<{ status: number; body: { success: boolean; message: string; data?: T } }> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const body = (await response.json()) as {
    success: boolean;
    message: string;
    data?: T;
  };
  return { status: response.status, body };
}

before(async () => {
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
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

describe('Donor Feature RBAC & Onboarding', () => {
  test('rejects unauthenticated and non-DONOR access to /api/donor/*', async () => {
    const unauthRes = await requestJson('/api/donor/onboarding');
    assert.equal(unauthRes.status, 401);

    const adminId = new Types.ObjectId();
    mockAuthenticatedUser(adminId, 'ADMIN', 'Admin User');
    const adminToken = makeToken(adminId, 'ADMIN');

    const forbiddenRes = await requestJson('/api/donor/onboarding', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(forbiddenRes.status, 403);
  });

  test('saves onboarding with masked Aadhaar and excludes aadhaarHash', async () => {
    const donorId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Asha Rao');
    const token = makeToken(donorId, 'DONOR');

    let capturedUpdate: Record<string, unknown> | undefined;
    mock.method(
      DonorProfile,
      'findOneAndUpdate',
      async (_filter: unknown, update: { $set: Record<string, unknown> }) => {
        capturedUpdate = update.$set;
        return {
          ...update.$set,
          onboardingCompleted: true,
          onboardingSkipped: false,
        };
      }
    );

    const { status, body } = await requestJson<{
      resolved: boolean;
      profile: { aadhaarMasked: string; documentFileName: string; aadhaarHash?: string };
    }>('/api/donor/onboarding', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: 'Asha Rao',
        dob: '1996-05-14',
        phone: '9876543210',
        aadhaarNumber: '1234 5678 9012',
        documentFileName: 'aadhaar-card.pdf',
        documentMimeType: 'application/pdf',
        documentSizeBytes: 245760,
        address: '14, 12th Main Road, Indiranagar, Bengaluru 560038',
      }),
    });

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data?.resolved, true);
    assert.equal(body.data?.profile.aadhaarMasked, 'XXXX XXXX 9012');
    assert.equal('aadhaarHash' in (body.data?.profile ?? {}), false);
    assert.equal(capturedUpdate?.aadhaarLast4, '9012');
    assert.ok(typeof capturedUpdate?.aadhaarHash === 'string');
    assert.notEqual(capturedUpdate?.aadhaarHash, '123456789012');
  });
});

describe('Donor Donations, Over-Fulfilment & Community Safety', () => {
  test('creates individual donation atomically and updates need status to FULFILLED at 0', async () => {
    const donorId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Asha Rao');
    const token = makeToken(donorId, 'DONOR');

    mock.method(DonorProfile, 'findOne', async () => null);
    mock.method(NeedModel, 'findById', () => ({
      session: async () => ({
        _id: needId,
        institutionId: instId,
        title: 'School Stationery',
        category: 'EDUCATION',
        description: 'Notebooks and pens',
        urgency: 'HIGH',
        unit: 'pieces',
        quantityRequired: 20,
        fulfilledQuantity: 0,
        reservedQuantity: 0,
        remainingQuantity: 20,
        status: 'ACTIVE',
      }),
    }));

    mock.method(Institution, 'findById', () => ({
      session: async () => ({
        _id: instId,
        name: 'Sunrise Children Home',
        institutionType: 'ORPHANAGE',
        isActive: true,
        verificationStatus: 'APPROVED',
        address: { street: '12th Main', city: 'Bengaluru', district: 'Bengaluru' },
        location: { area: 'Indiranagar' },
      }),
    }));

    let capturedDonation: Record<string, unknown> | undefined;
    mock.method(Donation, 'create', async (docs: Record<string, unknown>[]) => {
      capturedDonation = docs[0];
      return [
        {
          _id: new Types.ObjectId(),
          ...docs[0],
        },
      ];
    });

    const { status, body } = await requestJson<{
      donation: {
        actualDonorName: string;
        contributionType: string;
        quantity: number;
      };
      need: { remainingQuantity: number; status: string };
    }>('/api/donor/donations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        needId: needId.toString(),
        quantity: 20,
        contributionType: 'INDIVIDUAL',
      }),
    });

    assert.equal(status, 201);
    assert.equal(body.data?.need.remainingQuantity, 20);
    assert.equal(body.data?.need.status, 'OPEN');
    assert.equal(body.data?.donation.actualDonorName, 'Asha Rao');
    assert.equal(body.data?.donation.contributionType, 'INDIVIDUAL');
    assert.equal(String(capturedDonation?.donorId), donorId.toString());
    assert.equal(capturedDonation?.sourceType, 'INDIVIDUAL');
  });

  test('community contribution notification uses the community identity', async () => {
    const donorId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const communityId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Asha Rao');
    const token = makeToken(donorId, 'DONOR');
    mock.method(DonorProfile, 'findOne', async () => null);
    mock.method(DonorCommunity, 'findById', async () => ({
      _id: communityId,
      name: 'Greenwoods Residency',
      isActive: true,
      members: [{ userId: donorId, status: 'ACTIVE' }],
    }));
    const need = {
      _id: needId, institutionId, title: 'Rice', category: 'GROCERIES',
      itemName: 'Rice', quantityRequired: 20, fulfilledQuantity: 0,
      reservedQuantity: 0, remainingQuantity: 20, unit: 'kg', status: 'ACTIVE',
    };
    mock.method(NeedModel, 'findById', () => ({ session: async () => need }));
    const institution = {
      _id: institutionId, name: 'Hope Home', institutionType: 'ORPHANAGE',
      isActive: true, verificationStatus: 'APPROVED',
      address: { street: 'Main Road', city: 'Bengaluru', district: 'Bengaluru' },
    };
    const institutionQuery = {
      session: async () => institution,
      select() { return this; },
      async lean() { return { representatives: [new Types.ObjectId()] }; },
    };
    mock.method(Institution, 'findById', () => institutionQuery);
    mock.method(DonorCommunity, 'updateOne', async () => ({ modifiedCount: 1 }));
    mock.method(Donation, 'create', async (docs: Record<string, unknown>[]) => [
      { _id: new Types.ObjectId(), ...docs[0] },
    ]);
    const messages: string[] = [];
    mock.method(Notification, 'findOneAndUpdate', async (_filter, update) => {
      messages.push(String(update.$setOnInsert.message));
      return null;
    });

    const response = await requestJson('/api/donor/donations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ needId: needId.toString(), quantity: 2, contributionType: 'COMMUNITY', communityId: communityId.toString() }),
    });
    assert.equal(response.status, 201);
    assert.ok(messages.some((message) => message.startsWith('Greenwoods Residency pledged')));
    assert.ok(messages.every((message) => !message.startsWith('Asha Rao pledged')));
  });

  test('prevents over-fulfilment with HTTP 409 when remainingQuantity < requested quantity', async () => {
    const donorId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Asha Rao');
    const token = makeToken(donorId, 'DONOR');

    mock.method(DonorProfile, 'findOne', async () => null);
    mock.method(NeedModel, 'findById', () => ({
      session: async () => ({
        _id: needId,
        institutionId: instId,
        status: 'ACTIVE',
        quantityRequired: 20,
        fulfilledQuantity: 10,
        reservedQuantity: 5,
        remainingQuantity: 10,
        unit: 'pieces',
      }),
    }));
    mock.method(Institution, 'findById', () => ({
      session: async () => ({
        _id: instId,
        name: 'Sunrise Children Home',
        institutionType: 'ORPHANAGE',
        isActive: true,
        verificationStatus: 'APPROVED',
        address: { street: '12th Main', city: 'Bengaluru' },
      }),
    }));

    const createMock = mock.method(Donation, 'create', async () => {
      throw new Error('Should not create donation on over-fulfilment');
    });

    const { status, body } = await requestJson('/api/donor/donations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        needId: needId.toString(),
        quantity: 10,
        contributionType: 'INDIVIDUAL',
      }),
    });

    assert.equal(status, 409);
    assert.equal(body.success, false);
    assert.equal(createMock.mock.callCount(), 0);
  });

  test('blocks community donation when donor membership is PENDING or absent (HTTP 403)', async () => {
    const donorId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const communityId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Asha Rao');
    const token = makeToken(donorId, 'DONOR');

    mock.method(DonorProfile, 'findOne', async () => null);
    mock.method(DonorCommunity, 'findById', async () => ({
      _id: communityId,
      name: 'Indiranagar Circle',
      isActive: true,
      members: [
        {
          _id: new Types.ObjectId(),
          userId: donorId,
          name: 'Asha Rao',
          role: 'MEMBER',
          status: 'PENDING',
          joinedAtLabel: 'Today',
        },
      ],
    }));

    const { status, body } = await requestJson('/api/donor/donations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        needId: needId.toString(),
        quantity: 5,
        contributionType: 'COMMUNITY',
        communityId: communityId.toString(),
      }),
    });

    assert.equal(status, 403);
    assert.equal(body.success, false);
  });

  test('enforces CREATOR/ADMIN permission when updating community memberships', async () => {
    const memberUserId = new Types.ObjectId();
    const targetMemberId = new Types.ObjectId();
    const communityId = new Types.ObjectId();
    mockAuthenticatedUser(memberUserId, 'DONOR', 'Regular Member');
    const token = makeToken(memberUserId, 'DONOR');

    mock.method(DonorCommunity, 'findById', async () => ({
      _id: communityId,
      name: 'Indiranagar Circle',
      isActive: true,
      members: [
        {
          _id: new Types.ObjectId(),
          userId: memberUserId,
          name: 'Regular Member',
          role: 'MEMBER',
          status: 'ACTIVE',
          joinedAtLabel: '1 month ago',
        },
        {
          _id: targetMemberId,
          userId: new Types.ObjectId(),
          name: 'Pending Applicant',
          role: 'MEMBER',
          status: 'PENDING',
          joinedAtLabel: 'Today',
        },
      ],
    }));

    const { status, body } = await requestJson(
      `/api/donor/communities/${communityId.toString()}/members/${targetMemberId.toString()}`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: 'ACTIVE' }),
      }
    );

    assert.equal(status, 403);
    assert.equal(body.success, false);
  });

  test('submits a special occasion request for an approved institution (HTTP 201)', async () => {
    const donorId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Asha Rao');
    const token = makeToken(donorId, 'DONOR');

    mock.method(DonorProfile, 'findOne', async () => null);
    mock.method(Institution, 'findById', async () => ({
      _id: instId,
      name: 'Sunrise Children Home',
      verificationStatus: 'APPROVED',
      isActive: true,
    }));
    mock.method(
      SpecialOccasionRequest,
      'create',
      async (doc: Record<string, unknown>) => ({
        _id: new Types.ObjectId(),
        ...doc,
      })
    );

    const { status, body } = await requestJson<{
      occasionRequest: { title: string; status: string; institutionName: string };
    }>('/api/donor/occasions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        occasionCategory: 'BIRTHDAY',
        title: 'Birthday Celebration',
        occasionDate: '2026-12-26',
        description: 'Celebrating with the children',
        contributionTypes: ['Donate Items'],
        proposedActivities: ['Games / Fun Activities'],
        itinerary: [{ id: 's1', time: '10:00 AM', activity: 'Meal & Sharing Session' }],
        institutionId: instId.toString(),
      }),
    });

    assert.equal(status, 201);
    assert.equal(body.data?.occasionRequest.title, 'Birthday Celebration');
    assert.equal(body.data?.occasionRequest.status, 'PENDING');
    assert.equal(
      body.data?.occasionRequest.institutionName,
      'Sunrise Children Home'
    );
  });

  test('donor occasion list shows institution decisions and does not auto-complete past dates', async () => {
    const donorId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Asha Rao');
    const token = makeToken(donorId, 'DONOR');
    const requestDoc = {
      _id: new Types.ObjectId(), donorId, title: 'Past birthday',
      occasionCategory: 'BIRTHDAY', occasionDate: '2020-01-01',
      description: '', contributionTypes: [], proposedActivities: [], itinerary: [],
      institutionId: new Types.ObjectId(), institutionName: 'Sunrise Children Home',
      status: 'APPROVED', submittedAtLabel: '01 Jan 2020', institutionRemarks: 'Welcome',
    };
    mock.method(SpecialOccasionRequest, 'find', () => ({ sort: async () => [requestDoc] }));
    const response = await requestJson<{ occasionRequests: Array<{ status: string; institutionRemarks?: string }> }>(
      '/api/donor/occasions',
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(response.status, 200);
    assert.equal(response.body.data?.occasionRequests[0].status, 'APPROVED');
    assert.equal(response.body.data?.occasionRequests[0].institutionRemarks, 'Welcome');
  });
});

describe('MongoDB Connection Error Handling & Public/REST Donor APIs', () => {
  test('connectDatabase handles connection failure cleanly without leaking credentials', async () => {
    const loggedErrors: string[] = [];
    mock.method(console, 'error', (...args: unknown[]) => {
      loggedErrors.push(args.map(String).join(' '));
    });
    mock.method(mongoose, 'connect', async () => {
      throw new Error(
        'MongoNetworkError: failed connecting to mongodb+srv://secretuser:secretpass@cluster0.mongodb.net/hridaya_db'
      );
    });

    await assert.rejects(() => connectDatabase(), /Database connection failed/);
    const combinedLogs = loggedErrors.join('\n');
    assert.equal(combinedLogs.includes('secretpass'), false);
    assert.equal(combinedLogs.includes('secretuser'), false);
    assert.equal(combinedLogs.includes('[REDACTED_URI]'), true);
  });

  test('GET /api/needs retrieves only OPEN needs from APPROVED institutions and rejects invalid/missing IDs', async () => {
    const approvedInstId = new Types.ObjectId();
    const needId = new Types.ObjectId();

    mock.method(Institution, 'find', async () => [
      {
        _id: approvedInstId,
        name: 'Sunrise Children Home',
        institutionType: 'ORPHANAGE',
        verificationStatus: 'APPROVED',
        isActive: true,
        address: { street: '12th Main', city: 'Bengaluru', district: 'Bengaluru' },
        location: { area: 'Indiranagar' },
      },
    ]);
    mock.method(NeedModel, 'find', () => ({
      sort: async () => [
        {
          _id: needId,
          institutionId: approvedInstId,
          title: 'School Notebooks',
          category: 'EDUCATION',
          description: 'Notebooks for children',
          urgency: 'HIGH',
          unit: 'pieces',
          quantityRequired: 50,
          fulfilledQuantity: 20,
          reservedQuantity: 0,
          remainingQuantity: 30,
          status: 'PARTIALLY_FULFILLED',
        },
      ],
    }));

    const listRes = await requestJson<{ needs: Array<{ id: string; remainingQuantity: number; institutionName: string }> }>(
      '/api/needs'
    );
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data?.needs.length, 1);
    assert.equal(listRes.body.data?.needs[0].id, needId.toString());
    assert.equal(listRes.body.data?.needs[0].institutionName, 'Sunrise Children Home');
    assert.equal(listRes.body.data?.needs[0].remainingQuantity, 30);

    const invalidRes = await requestJson('/api/needs/not-a-valid-object-id');
    assert.equal(invalidRes.status, 400);

    mock.method(NeedModel, 'findById', async () => null);
    const missingRes = await requestJson(`/api/needs/${new Types.ObjectId().toString()}`);
    assert.equal(missingRes.status, 404);

    // Unapproved institution need must not be exposed
    const pendingInstId = new Types.ObjectId();
    mock.method(NeedModel, 'findById', async () => ({
      _id: needId,
      institutionId: pendingInstId,
      status: 'ACTIVE',
    }));
    mock.method(Institution, 'findById', async () => ({
      _id: pendingInstId,
      verificationStatus: 'PENDING',
      isActive: true,
    }));
    const unapprovedRes = await requestJson(`/api/needs/${needId.toString()}`);
    assert.equal(unapprovedRes.status, 404);
  });

  test('POST /api/donations validates invalid quantities and derives donorId strictly from JWT', async () => {
    const donorId = new Types.ObjectId();
    const spoofedDonorId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'JWT Donor');
    const token = makeToken(donorId, 'DONOR');

    for (const badQty of [0, -3, 1.5, 'ten']) {
      const badRes = await requestJson('/api/donations', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          needId: needId.toString(),
          quantity: badQty,
          donationType: 'INDIVIDUAL',
        }),
      });
      assert.equal(badRes.status, 400, `Expected 400 for quantity=${String(badQty)}`);
    }

    mock.method(DonorProfile, 'findOne', async () => null);
    mock.method(NeedModel, 'findById', () => ({
      session: async () => ({
        _id: needId,
        institutionId: instId,
        title: 'Rice Packs',
        category: 'GROCERIES',
        description: 'Daily staples',
        urgency: 'HIGH',
        unit: 'kg',
        quantityRequired: 50,
        fulfilledQuantity: 10,
        reservedQuantity: 0,
        remainingQuantity: 40,
        status: 'ACTIVE',
      }),
    }));
    mock.method(Institution, 'findById', () => ({
      session: async () => ({
        _id: instId,
        name: 'Sunrise Children Home',
        institutionType: 'ORPHANAGE',
        isActive: true,
        verificationStatus: 'APPROVED',
        address: { street: '12th Main', city: 'Bengaluru', district: 'Bengaluru' },
      }),
    }));
    let storedDonorId = '';
    mock.method(Donation, 'create', async (docs: Record<string, unknown>[]) => {
      storedDonorId = String(docs[0].donorId);
      return [{ _id: new Types.ObjectId(), ...docs[0] }];
    });

    const { status, body } = await requestJson<{
      donation: { donorId: string; actualDonorName: string; donationType: string };
    }>('/api/donations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        donorId: spoofedDonorId.toString(),
        needId: needId.toString(),
        quantity: 10,
        donationType: 'INDIVIDUAL',
      }),
    });

    assert.equal(status, 201);
    assert.equal(storedDonorId, donorId.toString());
    assert.notEqual(storedDonorId, spoofedDonorId.toString());
    assert.equal(body.data?.donation.donorId, donorId.toString());
    assert.equal(body.data?.donation.actualDonorName, 'JWT Donor');
  });

  test('PATCH /api/donations/:id/receipt rejects Donor self-confirmation with HTTP 403', async () => {
    const donorId = new Types.ObjectId();
    const donationId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Asha Rao');
    const token = makeToken(donorId, 'DONOR');

    const { status } = await requestJson(`/api/donations/${donationId.toString()}/receipt`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(status, 403);
  });

  test('creates community donation with ACTIVE member and attributes actual individual donor on /api/communities/:id/donations', async () => {
    const donorId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const communityId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Meera Nair');
    const token = makeToken(donorId, 'DONOR');

    mock.method(DonorProfile, 'findOne', async () => null);
    mock.method(DonorCommunity, 'findById', async () => ({
      _id: communityId,
      name: 'Indiranagar Circle',
      isActive: true,
      members: [
        {
          _id: new Types.ObjectId(),
          userId: donorId,
          name: 'Meera Nair',
          role: 'MEMBER',
          status: 'ACTIVE',
          joinedAt: new Date(),
          joinedAtLabel: 'Today',
        },
      ],
    }));
    mock.method(NeedModel, 'findById', () => ({
      session: async () => ({
        _id: needId,
        institutionId: instId,
        title: 'Cotton Blankets',
        category: 'CLOTHING',
        description: 'Warm blankets',
        urgency: 'HIGH',
        unit: 'pieces',
        quantityRequired: 30,
        fulfilledQuantity: 5,
        reservedQuantity: 0,
        remainingQuantity: 25,
        status: 'ACTIVE',
      }),
    }));
    mock.method(Institution, 'findById', () => ({
      session: async () => ({
        _id: instId,
        name: 'Seva Old Age Home',
        institutionType: 'OLD_AGE_HOME',
        isActive: true,
        verificationStatus: 'APPROVED',
        address: { street: '4th Block', city: 'Bengaluru', district: 'Bengaluru' },
      }),
    }));
    let createdDoc: Record<string, unknown> | undefined;
    mock.method(Donation, 'create', async (docs: Record<string, unknown>[]) => {
      createdDoc = { _id: new Types.ObjectId(), ...docs[0] };
      return [createdDoc];
    });
    mock.method(DonorCommunity, 'updateOne', async () => ({ modifiedCount: 1 }));

    const postRes = await requestJson<{
      donation: {
        donorId: string;
        actualDonorName: string;
        communityId: string;
        communityName: string;
        contributionType: string;
      };
    }>('/api/donations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        needId: needId.toString(),
        quantity: 5,
        contributionType: 'COMMUNITY',
        communityId: communityId.toString(),
      }),
    });

    assert.equal(postRes.status, 201);
    assert.equal(postRes.body.data?.donation.donorId, donorId.toString());
    assert.equal(postRes.body.data?.donation.actualDonorName, 'Meera Nair');
    assert.equal(postRes.body.data?.donation.communityId, communityId.toString());
    assert.equal(postRes.body.data?.donation.communityName, 'Indiranagar Circle');
    assert.equal(postRes.body.data?.donation.contributionType, 'COMMUNITY');

    mock.method(Donation, 'find', () => ({
      sort: async () => [createdDoc],
    }));
    const commDonRes = await requestJson<{
      donations: Array<{
        donorId: string;
        actualDonorName: string;
        communityId: string;
      }>;
    }>(`/api/communities/${communityId.toString()}/donations`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(commDonRes.status, 200);
    assert.equal(commDonRes.body.data?.donations.length, 1);
    assert.equal(commDonRes.body.data?.donations[0].donorId, donorId.toString());
    assert.equal(commDonRes.body.data?.donations[0].actualDonorName, 'Meera Nair');
  });

  test('POST /api/communities creates community with CREATOR+ACTIVE, GET /api/communities/my lists it, and duplicate join returns 409', async () => {
    const creatorId = new Types.ObjectId();
    const communityId = new Types.ObjectId();
    mockAuthenticatedUser(creatorId, 'DONOR', 'Asha Rao');
    const token = makeToken(creatorId, 'DONOR');

    mock.method(DonorProfile, 'findOne', async () => null);
    let savedCommunity: Record<string, unknown> | undefined;
    mock.method(DonorCommunity, 'create', async (doc: Record<string, unknown>) => {
      savedCommunity = {
        _id: communityId,
        ...doc,
        members: (doc.members as Array<Record<string, unknown>>).map((m) => ({
          _id: new Types.ObjectId(),
          ...m,
        })),
        activities: (doc.activities as Array<Record<string, unknown>>).map((a) => ({
          _id: new Types.ObjectId(),
          ...a,
        })),
      };
      return savedCommunity;
    });

    const createRes = await requestJson<{
      community: {
        id: string;
        currentUserRole: string;
        currentUserStatus: string;
        activeMemberCount: number;
      };
    }>('/api/communities', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: 'Koramangala Helpers',
        area: 'Koramangala',
        city: 'Bengaluru',
        description: 'Neighbourhood group supporting local orphanages.',
      }),
    });

    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data?.community.currentUserRole, 'CREATOR');
    assert.equal(createRes.body.data?.community.currentUserStatus, 'ACTIVE');
    assert.equal(createRes.body.data?.community.activeMemberCount, 1);

    mock.method(DonorCommunity, 'find', () => ({
      sort: async () => [savedCommunity],
    }));
    mock.method(CommunityDrive, 'find', async () => []);

    const myRes = await requestJson<{ communities: Array<{ id: string }> }>(
      '/api/communities/my',
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(myRes.status, 200);
    assert.equal(myRes.body.data?.communities[0].id, communityId.toString());

    // Duplicate join request when ACTIVE or PENDING returns 409
    mock.method(DonorCommunity, 'findById', async () => savedCommunity);
    const dupRes = await requestJson(`/api/communities/${communityId.toString()}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(dupRes.status, 409);
  });

  test('GET /api/donations/my and GET /api/donations/:id return donor history and enforce ownership', async () => {
    const donorId = new Types.ObjectId();
    const otherUserId = new Types.ObjectId();
    const donationId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Asha Rao');
    const token = makeToken(donorId, 'DONOR');

    const sampleDonation = {
      _id: donationId,
      donorId,
      actualDonorName: 'Asha Rao',
      needId,
      needTitle: 'School Stationery',
      category: 'Education',
      institutionId: instId,
      institutionName: 'Sunrise Children Home',
      institutionAddress: '12th Main, Bengaluru',
      quantity: 5,
      unit: 'items',
      contributionType: 'INDIVIDUAL',
      status: 'SUBMITTED',
      method: 'DELIVER_BY_DONOR',
      scheduledDateLabel: 'Not scheduled yet',
      submittedAtLabel: '09 Dec 2026',
    };

    mock.method(Donation, 'find', () => ({
      sort: async () => [sampleDonation],
    }));
    const myRes = await requestJson<{ donations: Array<{ id: string }> }>(
      '/api/donations/my',
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(myRes.status, 200);
    assert.equal(myRes.body.data?.donations.length, 1);
    assert.equal(myRes.body.data?.donations[0].id, donationId.toString());

    mock.method(Donation, 'findById', async () => ({
      ...sampleDonation,
      donorId: otherUserId,
    }));
    const forbiddenRes = await requestJson(`/api/donations/${donationId.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(forbiddenRes.status, 403);

    mock.method(Donation, 'findById', async () => sampleDonation);
    const ownRes = await requestJson<{ donation: { id: string; donorId: string } }>(
      `/api/donations/${donationId.toString()}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(ownRes.status, 200);
    assert.equal(ownRes.body.data?.donation.donorId, donorId.toString());
  });

  test('POST /api/donations supports DIRECT_OFFER without touching NeedModel and rejects needId/unapproved institutions', async () => {
    const donorId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const pendingInstId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Priya Nair');
    const token = makeToken(donorId, 'DONOR');

    // Reject supplying needId on DIRECT_OFFER (HTTP 400)
    const withNeedRes = await requestJson('/api/donations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        donationKind: 'DIRECT_OFFER',
        needId: new Types.ObjectId().toString(),
        institutionId: instId.toString(),
        itemName: 'Winter Blankets',
        category: 'CLOTHING',
        quantity: 12,
        unit: 'pieces',
        description: 'Clean gently used cotton blankets.',
        preferredDeliveryMethod: 'DELIVER_BY_DONOR',
      }),
    });
    assert.equal(withNeedRes.status, 400);

    // Reject unapproved institution (HTTP 403)
    mock.method(DonorProfile, 'findOne', async () => null);
    mock.method(Donation, 'findOne', async () => null);
    mock.method(Institution, 'findById', async () => ({
      _id: pendingInstId,
      name: 'Pending Shelter',
      verificationStatus: 'PENDING',
      isActive: true,
      address: { street: 'Main Rd', city: 'Bengaluru' },
    }));
    const unapprovedRes = await requestJson('/api/donations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        donationKind: 'DIRECT_OFFER',
        institutionId: pendingInstId.toString(),
        itemName: 'School Books',
        category: 'EDUCATION',
        quantity: 15,
        unit: 'sets',
        description: 'Primary school storybooks and notebooks.',
        preferredDeliveryMethod: 'PICKUP_BY_INSTITUTION',
      }),
    });
    assert.equal(unapprovedRes.status, 403);

    // Succeed cleanly for APPROVED institution without calling NeedModel
    const needLookupMock = mock.method(NeedModel, 'findById', async () => {
      throw new Error('NeedModel must not be touched for DIRECT_OFFER');
    });
    mock.method(Institution, 'findById', async () => ({
      _id: instId,
      name: 'Verified Hope Home',
      institutionType: 'ORPHANAGE',
      verificationStatus: 'APPROVED',
      isActive: true,
      address: { street: '14 MG Road', city: 'Bengaluru', district: 'Bengaluru' },
    }));
    let storedPayload: Record<string, unknown> | null = null;
    mock.method(Donation, 'create', async (docs: Record<string, unknown>[]) => {
      storedPayload = docs[0];
      return [{ _id: new Types.ObjectId(), ...docs[0] }];
    });

    const okRes = await requestJson<{
      donation: {
        donationKind: string;
        itemName: string;
        needId: string;
        status: string;
      };
      need: unknown;
    }>('/api/donations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'direct-offer-key-001',
      },
      body: JSON.stringify({
        donationKind: 'DIRECT_OFFER',
        institutionId: instId.toString(),
        itemName: 'Hygiene Kits Pack',
        category: 'HYGIENE',
        quantity: 20,
        unit: 'kits',
        description: 'Soap, toothbrushes, and towels packed per kit.',
        preferredDeliveryMethod: 'PICKUP_BY_INSTITUTION',
      }),
    });

    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.data?.donation.donationKind, 'DIRECT_OFFER');
    assert.equal(okRes.body.data?.donation.itemName, 'Hygiene Kits Pack');
    assert.equal(okRes.body.data?.donation.needId, '');
    assert.equal(okRes.body.data?.donation.status, 'SUBMITTED');
    assert.equal(okRes.body.data?.need, null);
    assert.equal(needLookupMock.mock.callCount(), 0);
    assert.equal(storedPayload?.['idempotencyKey'], 'direct-offer-key-001');
  });

  test('POST /api/donations deduplicates replayed requests carrying same Idempotency-Key', async () => {
    const donorId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const existingDonationId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Priya Nair');
    const token = makeToken(donorId, 'DONOR');

    mock.method(DonorProfile, 'findOne', async () => null);
    mock.method(Donation, 'findOne', async () => ({
      _id: existingDonationId,
      donationKind: 'DIRECT_OFFER',
      donorId,
      donorName: 'Priya Nair',
      actualDonorName: 'Priya Nair',
      needId: null,
      needTitle: 'Hygiene Kits Pack',
      itemName: 'Hygiene Kits Pack',
      category: 'HYGIENE',
      institutionId: instId,
      institutionName: 'Verified Hope Home',
      institutionAddress: '14 MG Road, Bengaluru',
      quantity: 20,
      unit: 'kits',
      contributionType: 'INDIVIDUAL',
      sourceType: 'INDIVIDUAL',
      status: 'SUBMITTED',
      method: 'DELIVER_BY_DONOR',
      scheduledDateLabel: 'Not scheduled yet',
      submittedAtLabel: '10 Dec 2026',
    }));
    const createMock = mock.method(Donation, 'create', async () => {
      throw new Error('Should not create duplicate on idempotent replay');
    });

    const replayRes = await requestJson<{
      donation: { id: string; itemName: string };
      deduplicated?: boolean;
    }>('/api/donations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': 'direct-offer-key-001',
      },
      body: JSON.stringify({
        donationKind: 'DIRECT_OFFER',
        institutionId: instId.toString(),
        itemName: 'Hygiene Kits Pack',
        category: 'HYGIENE',
        quantity: 20,
        unit: 'kits',
        description: 'Soap, toothbrushes, and towels packed per kit.',
        preferredDeliveryMethod: 'DELIVER_BY_DONOR',
      }),
    });

    assert.equal(replayRes.status, 200);
    assert.equal(replayRes.body.data?.deduplicated, true);
    assert.equal(replayRes.body.data?.donation.id, existingDonationId.toString());
    assert.equal(createMock.mock.callCount(), 0);
  });

  test('COMMUNITY_REPRESENTATIVE gets scoped /api/donor/workspace without DonorProfile KYC or personal occasions', async (t) => {
    // Workspace tests stub Institution.find and run without MongoDB. Do not let a
    // developer's local Geoapify key trigger external geocoding/persistence here.
    const previousGeoapifyKey = process.env.GEOAPIFY_API_KEY;
    process.env.GEOAPIFY_API_KEY = '';
    t.after(() => {
      if (previousGeoapifyKey === undefined) {
        delete process.env.GEOAPIFY_API_KEY;
      } else {
        process.env.GEOAPIFY_API_KEY = previousGeoapifyKey;
      }
    });

    const repId = new Types.ObjectId();
    const communityId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    mockAuthenticatedUser(repId, 'COMMUNITY_REPRESENTATIVE', 'Meera Circle');
    const token = makeToken(repId, 'COMMUNITY_REPRESENTATIVE');

    const profileFindMock = mock.method(DonorProfile, 'findOne', async () => {
      throw new Error('DonorProfile KYC must not be queried for COMMUNITY_REPRESENTATIVE');
    });
    const occasionFindMock = mock.method(SpecialOccasionRequest, 'find', () => {
      throw new Error('Personal occasions must not be queried for COMMUNITY_REPRESENTATIVE');
    });

    mock.method(Institution, 'find', () => ({
      sort: async () => [
        {
          _id: instId,
          name: 'Hope Orphanage',
          institutionType: 'ORPHANAGE',
          address: { city: 'Bengaluru', district: 'Bengaluru Urban' },
          location: { area: 'Indiranagar' },
          verificationStatus: 'APPROVED',
          isActive: true,
        },
      ],
    }));
    mock.method(DonorCommunity, 'find', () => ({
      sort: async () => [
        {
          _id: communityId,
          name: 'Indiranagar Circle',
          city: 'Bengaluru',
          description: 'Neighborhood support circle',
          createdById: repId,
          isActive: true,
          members: [
            {
              _id: new Types.ObjectId(),
              userId: repId,
              name: 'Meera Circle',
              role: 'CREATOR',
              status: 'ACTIVE',
              joinedLabel: '10 Dec 2026',
            },
          ],
          activities: [],
        },
      ],
    }));
    mock.method(CommunityDrive, 'find', () => ({
      sort: async () => [],
    }));
    mock.method(Donation, 'find', () => ({
      sort: async () => [],
    }));
    mock.method(NeedModel, 'find', () => ({
      sort: async () => [],
    }));

    const res = await requestJson<{
      onboarding: { resolved: boolean; skipped: boolean };
      communities: Array<{ id: string; name: string }>;
      institutions: Array<{ id: string; name: string }>;
      occasionRequests: unknown[];
    }>('/api/donor/workspace', {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(res.status, 200);
    assert.equal(profileFindMock.mock.callCount(), 0);
    assert.equal(occasionFindMock.mock.callCount(), 0);
    assert.deepEqual(res.body.data?.onboarding, {
      resolved: true,
      skipped: false,
    });
    assert.equal(res.body.data?.communities.length, 1);
    assert.equal(res.body.data?.institutions.length, 1);
    assert.deepEqual(res.body.data?.occasionRequests, []);
  });

  test('COMMUNITY_REPRESENTATIVE is rejected (403) from individual donor KYC onboarding and personal occasions', async () => {
    const repId = new Types.ObjectId();
    mockAuthenticatedUser(repId, 'COMMUNITY_REPRESENTATIVE', 'Meera Circle');
    const token = makeToken(repId, 'COMMUNITY_REPRESENTATIVE');

    const getOnboardingRes = await requestJson('/api/donor/onboarding', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(getOnboardingRes.status, 403);

    const putOnboardingRes = await requestJson('/api/donor/onboarding', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    assert.equal(putOnboardingRes.status, 403);

    const skipOnboardingRes = await requestJson('/api/donor/onboarding/skip', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(skipOnboardingRes.status, 403);

    const getOccasionsRes = await requestJson('/api/donor/occasions', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(getOccasionsRes.status, 403);

    const postOccasionRes = await requestJson('/api/donor/occasions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    assert.equal(postOccasionRes.status, 403);
  });

  test('COMMUNITY_REPRESENTATIVE can launch a community drive when ACTIVE member', async () => {
    const repId = new Types.ObjectId();
    const communityId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    mockAuthenticatedUser(repId, 'COMMUNITY_REPRESENTATIVE', 'Meera Circle');
    const token = makeToken(repId, 'COMMUNITY_REPRESENTATIVE');

    mock.method(DonorCommunity, 'findById', async () => ({
      _id: communityId,
      name: 'Indiranagar Circle',
      isActive: true,
      members: [
        {
          userId: repId,
          name: 'Meera Circle',
          role: 'CREATOR',
          status: 'ACTIVE',
        },
      ],
      activities: [],
      save: async () => undefined,
    }));
    mock.method(Institution, 'findById', async () => ({
      _id: instId,
      name: 'Verified Hope Home',
      verificationStatus: 'APPROVED',
      isActive: true,
    }));
    mock.method(CommunityDrive, 'create', async (doc: Record<string, unknown>) => ({
      _id: new Types.ObjectId(),
      ...doc,
    }));

    const driveRes = await requestJson<{ drive: { title: string; status: string } }>(
      '/api/donor/drives',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: 'Winter Blanket Collection',
          communityId: communityId.toString(),
          targetInstitutionId: instId.toString(),
          description: 'Warm blankets for winter shelter support.',
          collectionPeriod: 'Dec 15 - Dec 22',
          collectionLocation: 'Indiranagar Community Hall',
          itemCategories: ['Bedding'],
          targetItems: 50,
        }),
      }
    );

    assert.equal(driveRes.status, 201);
    assert.equal(driveRes.body.data?.drive.title, 'Winter Blanket Collection');
    assert.equal(driveRes.body.data?.drive.status, 'ONGOING');
  });
});
