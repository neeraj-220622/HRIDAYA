import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import mongoose, { Types } from 'mongoose';
import { connectDatabase } from '../../src/config/database';
import { Institution } from '../../src/models/institution.model';
import { User, UserRole } from '../../src/models/user.model';
import { DonorCommunity } from '../../src/features/donor/d-community.model';
import { DonorDonation } from '../../src/features/donor/d-donation.model';
import { DonorProfile } from '../../src/features/donor/d-donor-profile.model';
import { CommunityDrive } from '../../src/features/donor/d-drive.model';
import { DonorNeed } from '../../src/features/donor/d-need.model';
import { SpecialOccasionRequest } from '../../src/features/donor/d-occasion.model';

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
    let savedFulfilledStatus = false;
    mock.method(DonorNeed, 'findOneAndUpdate', async () => ({
      _id: needId,
      institutionId: instId,
      institutionName: 'Sunrise Children Home',
      institutionType: 'ORPHANAGE',
      city: 'Bengaluru',
      area: 'Indiranagar',
      distanceKm: 2.4,
      title: 'School Stationery',
      category: 'Education',
      description: 'Notebooks and pens',
      urgency: 'HIGH',
      unit: 'items',
      requiredQuantity: 20,
      remainingQuantity: 0,
      status: 'OPEN',
      save: async function () {
        savedFulfilledStatus = this.status === 'FULFILLED';
      },
    }));

    mock.method(Institution, 'findById', () => ({
      session: async () => ({
        _id: instId,
        isActive: true,
        verificationStatus: 'APPROVED',
        address: { street: '12th Main', city: 'Bengaluru' },
      }),
    }));

    let capturedDonation: Record<string, unknown> | undefined;
    mock.method(DonorDonation, 'create', async (docs: Record<string, unknown>[]) => {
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
    assert.equal(savedFulfilledStatus, true);
    assert.equal(body.data?.need.remainingQuantity, 0);
    assert.equal(body.data?.need.status, 'FULFILLED');
    assert.equal(body.data?.donation.actualDonorName, 'Asha Rao');
    assert.equal(body.data?.donation.contributionType, 'INDIVIDUAL');
    assert.equal(String(capturedDonation?.donorId), donorId.toString());
  });

  test('prevents over-fulfilment with HTTP 409 when remainingQuantity < requested quantity', async () => {
    const donorId = new Types.ObjectId();
    const needId = new Types.ObjectId();
    mockAuthenticatedUser(donorId, 'DONOR', 'Asha Rao');
    const token = makeToken(donorId, 'DONOR');

    mock.method(DonorProfile, 'findOne', async () => null);
    mock.method(DonorNeed, 'findOneAndUpdate', async () => null);
    mock.method(DonorNeed, 'findById', () => ({
      session: async () => ({
        _id: needId,
        isActive: true,
        status: 'OPEN',
        remainingQuantity: 5,
        unit: 'items',
      }),
    }));

    const createMock = mock.method(DonorDonation, 'create', async () => {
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
        proposedActivities: ['Cake Cutting'],
        itinerary: [{ id: 's1', time: '10:00 AM', activity: 'Cake Cutting' }],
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

    mock.method(Institution, 'find', async () => [{ _id: approvedInstId }]);
    mock.method(DonorNeed, 'find', () => ({
      sort: async () => [
        {
          _id: needId,
          institutionId: approvedInstId,
          institutionName: 'Sunrise Children Home',
          institutionType: 'ORPHANAGE',
          city: 'Bengaluru',
          area: 'Indiranagar',
          distanceKm: 2.4,
          title: 'School Notebooks',
          category: 'Education & Stationery',
          description: 'Notebooks for children',
          urgency: 'HIGH',
          unit: 'items',
          requiredQuantity: 50,
          remainingQuantity: 30,
          status: 'OPEN',
          isActive: true,
        },
      ],
    }));

    const listRes = await requestJson<{ needs: Array<{ id: string; remainingQuantity: number }> }>(
      '/api/needs'
    );
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data?.needs.length, 1);
    assert.equal(listRes.body.data?.needs[0].id, needId.toString());

    const invalidRes = await requestJson('/api/needs/not-a-valid-object-id');
    assert.equal(invalidRes.status, 400);

    mock.method(DonorNeed, 'findById', async () => null);
    const missingRes = await requestJson(`/api/needs/${new Types.ObjectId().toString()}`);
    assert.equal(missingRes.status, 404);

    // Unapproved institution need must not be exposed
    const pendingInstId = new Types.ObjectId();
    mock.method(DonorNeed, 'findById', async () => ({
      _id: needId,
      institutionId: pendingInstId,
      isActive: true,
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
    mock.method(DonorNeed, 'findOneAndUpdate', async () => ({
      _id: needId,
      institutionId: instId,
      institutionName: 'Sunrise Children Home',
      institutionType: 'ORPHANAGE',
      city: 'Bengaluru',
      area: 'Indiranagar',
      distanceKm: 2.4,
      title: 'Rice Packs',
      category: 'Groceries',
      description: 'Daily staples',
      urgency: 'HIGH',
      unit: 'kg',
      requiredQuantity: 50,
      remainingQuantity: 40,
      status: 'OPEN',
    }));
    mock.method(Institution, 'findById', () => ({
      session: async () => ({
        _id: instId,
        isActive: true,
        verificationStatus: 'APPROVED',
        address: { street: '12th Main', city: 'Bengaluru' },
      }),
    }));
    let storedDonorId = '';
    mock.method(DonorDonation, 'create', async (docs: Record<string, unknown>[]) => {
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

  test('POST /api/donations handles concurrent contributions safely without over-fulfilment', async () => {
    const donor1 = new Types.ObjectId();
    const donor2 = new Types.ObjectId();
    const needId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const token1 = makeToken(donor1, 'DONOR');
    const token2 = makeToken(donor2, 'DONOR');

    mock.method(User, 'findById', (id: string) => {
      const record = {
        _id: new Types.ObjectId(id),
        id: id.toString(),
        name: id === donor1.toString() ? 'Donor One' : 'Donor Two',
        role: 'DONOR' as UserRole,
        isActive: true,
      };
      return Object.assign(Promise.resolve(record), {
        select: async () => record,
      });
    });
    mock.method(DonorProfile, 'findOne', async () => null);

    let simulatedRemaining = 10;
    mock.method(
      DonorNeed,
      'findOneAndUpdate',
      async (filter: { remainingQuantity?: { $gte?: number } }) => {
        const requested = filter.remainingQuantity?.$gte ?? 0;
        if (simulatedRemaining < requested) {
          return null;
        }
        simulatedRemaining -= requested;
        return {
          _id: needId,
          institutionId: instId,
          institutionName: 'Sunrise Children Home',
          institutionType: 'ORPHANAGE',
          city: 'Bengaluru',
          area: 'Indiranagar',
          distanceKm: 2.4,
          title: 'School Bags',
          category: 'Education',
          description: 'Bags for students',
          urgency: 'HIGH',
          unit: 'items',
          requiredQuantity: 10,
          remainingQuantity: simulatedRemaining,
          status: 'OPEN',
        };
      }
    );
    mock.method(DonorNeed, 'findById', () => ({
      session: async () => ({
        _id: needId,
        isActive: true,
        status: 'OPEN',
        remainingQuantity: simulatedRemaining,
        unit: 'items',
      }),
    }));
    mock.method(Institution, 'findById', () => ({
      session: async () => ({
        _id: instId,
        isActive: true,
        verificationStatus: 'APPROVED',
        address: { street: '12th Main', city: 'Bengaluru' },
      }),
    }));
    mock.method(DonorDonation, 'create', async (docs: Record<string, unknown>[]) => [
      { _id: new Types.ObjectId(), ...docs[0] },
    ]);

    const [res1, res2] = await Promise.all([
      requestJson('/api/donations', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token1}` },
        body: JSON.stringify({
          needId: needId.toString(),
          quantity: 8,
          donationType: 'INDIVIDUAL',
        }),
      }),
      requestJson('/api/donations', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token2}` },
        body: JSON.stringify({
          needId: needId.toString(),
          quantity: 8,
          donationType: 'INDIVIDUAL',
        }),
      }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);
    assert.equal(simulatedRemaining, 2);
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
    mock.method(DonorNeed, 'findOneAndUpdate', async () => ({
      _id: needId,
      institutionId: instId,
      institutionName: 'Seva Old Age Home',
      institutionType: 'OLD_AGE_HOME',
      city: 'Bengaluru',
      area: 'Jayanagar',
      distanceKm: 4.8,
      title: 'Cotton Blankets',
      category: 'Clothing & Bedding',
      description: 'Warm blankets',
      urgency: 'HIGH',
      unit: 'items',
      requiredQuantity: 30,
      remainingQuantity: 25,
      status: 'OPEN',
    }));
    mock.method(Institution, 'findById', () => ({
      session: async () => ({
        _id: instId,
        isActive: true,
        verificationStatus: 'APPROVED',
        address: { street: '4th Block', city: 'Bengaluru' },
      }),
    }));
    let createdDoc: Record<string, unknown> | undefined;
    mock.method(DonorDonation, 'create', async (docs: Record<string, unknown>[]) => {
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

    mock.method(DonorDonation, 'find', () => ({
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

    mock.method(DonorDonation, 'find', () => ({
      sort: async () => [sampleDonation],
    }));
    const myRes = await requestJson<{ donations: Array<{ id: string }> }>(
      '/api/donations/my',
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(myRes.status, 200);
    assert.equal(myRes.body.data?.donations.length, 1);
    assert.equal(myRes.body.data?.donations[0].id, donationId.toString());

    mock.method(DonorDonation, 'findById', async () => ({
      ...sampleDonation,
      donorId: otherUserId,
    }));
    const forbiddenRes = await requestJson(`/api/donations/${donationId.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(forbiddenRes.status, 403);

    mock.method(DonorDonation, 'findById', async () => sampleDonation);
    const ownRes = await requestJson<{ donation: { id: string; donorId: string } }>(
      `/api/donations/${donationId.toString()}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(ownRes.status, 200);
    assert.equal(ownRes.body.data?.donation.donorId, donorId.toString());
  });
});
