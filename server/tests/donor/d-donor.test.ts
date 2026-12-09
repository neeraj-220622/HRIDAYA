import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { Institution } from '../../src/models/institution.model';
import { User, UserRole } from '../../src/models/user.model';
import { DonorCommunity } from '../../src/features/donor/d-community.model';
import { DonorDonation } from '../../src/features/donor/d-donation.model';
import { DonorProfile } from '../../src/features/donor/d-donor-profile.model';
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
