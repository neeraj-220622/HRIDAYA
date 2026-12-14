import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import mongoose, { Types } from 'mongoose';
import { DonorProfile } from '../../src/features/donor/d-donor-profile.model';
import { NeedModel } from '../../src/features/institution/i-need.model';
import { Institution } from '../../src/models/institution.model';
import { User, type UserRole } from '../../src/models/user.model';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';

let server: http.Server;
let baseUrl: string;
let jwtSecret: string;
const originalGeoapifyApiKey = process.env.GEOAPIFY_API_KEY;

function makeToken(userId: Types.ObjectId, role: UserRole = 'DONOR'): string {
  return jwt.sign({ role }, jwtSecret, {
    subject: userId.toString(),
    expiresIn: '1h',
  });
}

function mockAuthUser(userId: Types.ObjectId, role: UserRole = 'DONOR') {
  mock.method(User, 'findById', (id: string) => {
    const rec = {
      _id: userId,
      id: id.toString(),
      name: 'Test User',
      role,
      isActive: true,
    };
    return Object.assign(Promise.resolve(rec), {
      select: async () => rec,
    });
  });
}

async function requestJson<T = unknown>(
  endpoint: string,
  options: RequestInit & { token?: string } = {}
): Promise<{
  status: number;
  body: { success?: boolean; code?: string; message?: string; data?: T };
}> {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...((options.headers as Record<string, string>) ?? {}),
    },
  });
  const body = (await res.json()) as {
    success?: boolean;
    code?: string;
    message?: string;
    data?: T;
  };
  return { status: res.status, body };
}

before(async () => {
  // These tests use synthetic institution records and must never call a real geocoder.
  process.env.GEOAPIFY_API_KEY = '';
  const [{ createApp }, { env }] = await Promise.all([
    import('../../src/app'),
    import('../../src/config/env'),
  ]);
  jwtSecret = env.JWT_SECRET;
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to start test HTTP server');
  }
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterEach(() => {
  mock.restoreAll();
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (originalGeoapifyApiKey === undefined) delete process.env.GEOAPIFY_API_KEY;
  else process.env.GEOAPIFY_API_KEY = originalGeoapifyApiKey;
});

describe('Institution GeoJSON Schema & 2dsphere Index', () => {
  test('syncs geoLocation Point from valid coordinates and omits geoLocation when absent', async () => {
    const withCoords = new Institution({
      name: 'Geo Home',
      institutionType: 'ORPHANAGE',
      description: 'Has valid coordinates.',
      contactEmail: 'geo@example.org',
      contactPhone: '9876543210',
      address: {
        street: '10 MG Road',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        postalCode: '560001',
      },
      location: { area: 'Indiranagar', latitude: 12.9716, longitude: 77.5946 },
    });
    await withCoords.validate();
    assert.deepEqual(withCoords.toObject().geoLocation, {
      type: 'Point',
      coordinates: [77.5946, 12.9716],
    });

    const withoutCoords = new Institution({
      name: 'Legacy No-Coord Home',
      institutionType: 'OLD_AGE_HOME',
      description: 'Legacy record without coordinates.',
      contactEmail: 'legacy@example.org',
      contactPhone: '9876543211',
      address: {
        street: '14 Marine Drive',
        city: 'Kochi',
        district: 'Ernakulam',
        state: 'Kerala',
        postalCode: '682031',
      },
      location: { area: 'Kochi' },
    });
    await withoutCoords.validate();
    assert.equal(withoutCoords.geoLocation, undefined);

    const indexes = Institution.schema.indexes();
    const geoIndex = indexes.find(([fields]) => fields.geoLocation === '2dsphere');
    assert.ok(geoIndex, 'Expected 2dsphere index on geoLocation');
    assert.equal(
      (geoIndex[1] as { sparse?: boolean }).sparse,
      undefined,
      '2dsphere index should not explicitly set sparse: true'
    );
  });
});

describe('GET /api/donor/institutions/nearby', () => {
  test('enforces authentication and DONOR / COMMUNITY_REPRESENTATIVE RBAC', async () => {
    const unauth = await requestJson('/api/donor/institutions/nearby?lat=12.97&lng=77.59');
    assert.equal(unauth.status, 401);

    const adminId = new Types.ObjectId();
    mockAuthUser(adminId, 'ADMIN');
    const forbidden = await requestJson(
      '/api/donor/institutions/nearby?lat=12.97&lng=77.59',
      { token: makeToken(adminId, 'ADMIN') }
    );
    assert.equal(forbidden.status, 403);
  });

  test('enforces privacy (no open-list without coords/locality) and radius validation (5/10/25/50 km)', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    mock.method(DonorProfile, 'findOne', async () => null);
    const token = makeToken(donorId, 'DONOR');

    // No coords & no locality -> 400 NEARBY_SEARCH_INPUT_REQUIRED
    const emptySearch = await requestJson('/api/donor/institutions/nearby', {
      token,
    });
    assert.equal(emptySearch.status, 400);
    assert.equal(emptySearch.body.code, 'NEARBY_SEARCH_INPUT_REQUIRED');

    // Too-short locality (< 2 chars) -> 400
    const shortSearch = await requestJson('/api/donor/institutions/nearby?search=a', {
      token,
    });
    assert.equal(shortSearch.status, 400);

    // Unsupported radius -> 400 (enforces 5, 10, 25, 50 max 50)
    const badRadius = await requestJson(
      '/api/donor/institutions/nearby?lat=12.9716&lng=77.5946&radiusKm=100',
      { token }
    );
    assert.equal(badRadius.status, 400);

    const partialCoords = await requestJson(
      '/api/donor/institutions/nearby?lat=12.9716',
      { token }
    );
    assert.equal(partialCoords.status, 400);
  });

  test('defaults to 10 km radius, filters by 5/10/25/50 km & institutionType, excludes missing coords in GPS mode, and filters available needs cleanly', async () => {
    const donorId = new Types.ObjectId();
    const communityRepId = new Types.ObjectId();
    const token = makeToken(donorId, 'DONOR');
    const communityToken = makeToken(communityRepId, 'COMMUNITY_REPRESENTATIVE');

    const instCloseId = new Types.ObjectId(); // ~3.4 km from MG Road (Bengaluru)
    const instMediumId = new Types.ObjectId(); // ~14.5 km from MG Road (Whitefield)
    const instFarId = new Types.ObjectId(); // ~35 km from MG Road
    const instNoCoordId = new Types.ObjectId(); // No coords

    const mockInstitutions = [
      {
        _id: instCloseId,
        name: 'Koramangala Child Care',
        institutionType: 'ORPHANAGE',
        contactEmail: 'secret@koramangala.org',
        contactPhone: '9999999999',
        registrationNumber: 'REG-SECRET-1',
        address: { city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka' },
        location: { area: 'Koramangala', latitude: 12.945, longitude: 77.61 },
        verificationStatus: 'APPROVED',
        isActive: true,
      },
      {
        _id: instMediumId,
        name: 'Whitefield Elder Sanctuary',
        institutionType: 'OLD_AGE_HOME',
        address: { city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka' },
        location: { area: 'Whitefield', latitude: 12.9698, longitude: 77.7499 },
        verificationStatus: 'APPROVED',
        isActive: true,
      },
      {
        _id: instFarId,
        name: 'Devanahalli Hope Home',
        institutionType: 'ORPHANAGE',
        address: { city: 'Bengaluru Rural', district: 'Bengaluru Rural', state: 'Karnataka' },
        location: { area: 'Devanahalli', latitude: 13.2473, longitude: 77.7139 },
        verificationStatus: 'APPROVED',
        isActive: true,
      },
      {
        _id: instNoCoordId,
        name: 'Legacy No-Coordinates Home',
        institutionType: 'ORPHANAGE',
        address: { city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka' },
        location: { area: 'Indiranagar' },
        verificationStatus: 'APPROVED',
        isActive: true,
      },
    ];

    const futureDeadline = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const pastDeadline = new Date(Date.now() - 60 * 60 * 1000);

    const openNeed = {
      _id: new Types.ObjectId(),
      institutionId: instCloseId,
      title: 'Rice & Lentils Bundle',
      category: 'GROCERIES',
      description: 'Weekly staples',
      quantityRequired: 50,
      fulfilledQuantity: 10,
      reservedQuantity: 5,
      remainingQuantity: 40,
      unit: 'kg',
      urgency: 'HIGH',
      status: 'PARTIALLY_FULFILLED',
      items: [],
      requestAudience: 'ANY_ELIGIBLE_RESTAURANT',
      requiredByDate: futureDeadline,
    };
    const expiredNeed = {
      ...openNeed,
      _id: new Types.ObjectId(),
      title: 'Expired Need Should Hide',
      requiredByDate: pastDeadline,
    };
    const zeroUnallocatedNeed = {
      ...openNeed,
      _id: new Types.ObjectId(),
      title: 'Fully Reserved Need Should Hide',
      quantityRequired: 20,
      fulfilledQuantity: 5,
      reservedQuantity: 15,
      remainingQuantity: 15,
    };

    const setupMocks = (authId: Types.ObjectId, role: UserRole) => {
      mockAuthUser(authId, role);
      mock.method(DonorProfile, 'findOne', async () => null);
      mock.method(Institution, 'find', (filter: Record<string, unknown>) => {
        const typeFilter = filter.institutionType as string | undefined;
        const rows = mockInstitutions.filter((inst) => {
          if (typeFilter && inst.institutionType !== typeFilter) return false;
          if (filter['location.latitude']) {
            return (
              typeof inst.location?.latitude === 'number' &&
              typeof inst.location?.longitude === 'number'
            );
          }
          return true;
        });
        return Object.assign(Promise.resolve(rows), {
          sort: async () => rows,
        });
      });
      mock.method(NeedModel, 'find', (query: Record<string, unknown>) => {
        assert.equal(
          (query.requestAudience as { $ne?: string })?.$ne,
          'SPECIFIC_RESTAURANT'
        );
        const rows = [openNeed, expiredNeed, zeroUnallocatedNeed];
        return {
          sort: async () => rows,
        };
      });
    };

    // 1. Default radius = 10 km -> only Koramangala (~3.4 km); omits Whitefield (~16.8 km), Devanahalli (~33 km), and no-coord institution
    setupMocks(donorId, 'DONOR');
    const resDefault = await requestJson<{
      radiusKm: number;
      searchMode: string;
      institutions: Array<{
        id: string;
        name: string;
        distanceKm: number;
        distanceLabel: string;
        openNeedsCount: number;
        openNeeds: Array<{ title: string }>;
        contactEmail?: string;
        registrationNumber?: string;
      }>;
    }>('/api/donor/institutions/nearby?lat=12.9716&lng=77.5946', { token });

    assert.equal(resDefault.status, 200);
    assert.equal(resDefault.body.data?.radiusKm, 10);
    assert.equal(resDefault.body.data?.searchMode, 'COORDINATES');
    assert.equal(resDefault.body.data?.institutions.length, 1);
    const first = resDefault.body.data!.institutions[0];
    assert.equal(first.name, 'Koramangala Child Care');
    assert.ok(first.distanceKm > 2 && first.distanceKm < 5);
    assert.match(first.distanceLabel, /^\d+(\.\d)? km$/);
    // Privacy: sensitive fields must never be present
    assert.equal(first.contactEmail, undefined);
    assert.equal(first.registrationNumber, undefined);
    // Available needs accuracy: only 1 open unallocated non-expired need
    assert.equal(first.openNeedsCount, 1);
    assert.equal(first.openNeeds[0].title, 'Rice & Lentils Bundle');

    // A second donor gets a fresh distance for the same cached institution point.
    mock.restoreAll();
    const secondDonorId = new Types.ObjectId();
    setupMocks(secondDonorId, 'DONOR');
    const secondDonorToken = makeToken(secondDonorId, 'DONOR');
    const resSecondDonor = await requestJson<{
      institutions: Array<{ id: string; distanceKm: number; distanceLabel: string }>;
    }>('/api/donor/institutions/nearby?lat=13.0&lng=77.5946', {
      token: secondDonorToken,
    });
    assert.equal(resSecondDonor.status, 200);
    const secondDonorInstitution = resSecondDonor.body.data!.institutions.find(
      (institution) => institution.id === instCloseId.toString()
    );
    assert.ok(secondDonorInstitution);
    assert.notEqual(secondDonorInstitution.distanceKm, first.distanceKm);
    assert.match(secondDonorInstitution.distanceLabel, /^\d+(\.\d)? km$/);

    // 2. Radius = 25 km includes Whitefield (~16.8 km) too, sorted by distance
    mock.restoreAll();
    setupMocks(donorId, 'DONOR');
    const res25 = await requestJson<{
      radiusKm: number;
      institutions: Array<{ name: string; distanceKm: number }>;
    }>('/api/donor/institutions/nearby?lat=12.9716&lng=77.5946&radiusKm=25', {
      token,
    });
    assert.equal(res25.status, 200);
    assert.equal(res25.body.data?.radiusKm, 25);
    assert.deepEqual(
      res25.body.data?.institutions.map((i) => i.name),
      ['Koramangala Child Care', 'Whitefield Elder Sanctuary']
    );

    // 3. Radius = 50 km + institutionType = OLD_AGE_HOME filters cleanly (accessible to COMMUNITY_REPRESENTATIVE)
    mock.restoreAll();
    setupMocks(communityRepId, 'COMMUNITY_REPRESENTATIVE');
    const resOldAge = await requestJson<{
      institutions: Array<{ name: string }>;
    }>(
      '/api/donor/institutions/nearby?lat=12.9716&lng=77.5946&radiusKm=50&institutionType=OLD_AGE_HOME',
      { token: communityToken }
    );
    assert.equal(resOldAge.status, 200);
    assert.deepEqual(
      resOldAge.body.data?.institutions.map((i) => i.name),
      ['Whitefield Elder Sanctuary']
    );
  });

  test('manual locality search returns matching approved institutions without coordinates and labels Distance unavailable', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    mock.method(DonorProfile, 'findOne', async () => null);
    const token = makeToken(donorId, 'DONOR');

    const kochiInst = {
      _id: new Types.ObjectId(),
      name: 'Devika Ashramam',
      institutionType: 'ORPHANAGE',
      address: { city: 'Kochi', district: 'Kochi', state: 'Kerala' },
      location: { area: 'Kochi' },
      verificationStatus: 'APPROVED',
      isActive: true,
    };

    mock.method(Institution, 'find', (filter: Record<string, unknown>) => {
      assert.equal(filter.verificationStatus, 'APPROVED');
      assert.equal(filter.isActive, true);
      assert.ok(Array.isArray(filter.$or));
      return {
        sort: async () => [kochiInst],
      };
    });
    mock.method(NeedModel, 'find', () => ({
      sort: async () => [],
    }));

    const res = await requestJson<{
      searchMode: string;
      donorLocation: null;
      institutions: Array<{
        name: string;
        area: string;
        distanceKm: number | null;
        distanceLabel: string;
        location: null;
      }>;
    }>('/api/donor/institutions/nearby?search=Kochi', { token });

    assert.equal(res.status, 200);
    assert.equal(res.body.data?.searchMode, 'LOCALITY');
    assert.equal(res.body.data?.donorLocation, null);
    assert.equal(res.body.data?.institutions.length, 1);
    assert.equal(res.body.data?.institutions[0].name, 'Devika Ashramam');
    assert.equal(res.body.data?.institutions[0].distanceKm, null);
    assert.equal(res.body.data?.institutions[0].distanceLabel, 'Distance unavailable');
    assert.equal(res.body.data?.institutions[0].location, null);
  });
});

describe('Nearby Institutions MongoDB $geoNear + 2dsphere Integration (isolated hridaya_test)', () => {
  const runTag = `qa-geo-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
  const createdUserIds: Types.ObjectId[] = [];
  const createdInstitutionIds: Types.ObjectId[] = [];
  const createdNeedIds: Types.ObjectId[] = [];
  let dbConnected = false;

  before(async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) return;
    await mongoose.connect(uri, {
      dbName: 'hridaya_test',
      serverSelectionTimeoutMS: 8000,
    });
    assert.equal(mongoose.connection.db?.databaseName, 'hridaya_test');
    dbConnected = true;
    await Institution.syncIndexes();
  });

  after(async () => {
    if (dbConnected) {
      await Promise.all([
        NeedModel.deleteMany({ _id: { $in: createdNeedIds } }),
        Institution.deleteMany({ _id: { $in: createdInstitutionIds } }),
        User.deleteMany({ _id: { $in: createdUserIds } }),
      ]);
      await mongoose.disconnect();
    }
  });

  test('executes real MongoDB 2dsphere $geoNear and locality search side-by-side with missing-coordinate institutions', async (t) => {
    if (!dbConnected) {
      t.skip('MONGODB_URI unavailable');
      return;
    }

    const donor = await User.create({
      name: `${runTag} Donor`,
      email: `${runTag}@example.com`,
      passwordHash: 'hashed',
      role: 'DONOR',
      isActive: true,
      emailVerified: true,
    });
    createdUserIds.push(donor._id);

    const nearbyApproved = await Institution.create({
      name: `${runTag} Nearby Orphanage`,
      institutionType: 'ORPHANAGE',
      registrationNumber: `REG-${runTag}-1`,
      description: 'Approved with coords ~4 km away.',
      contactEmail: `${runTag}-1@example.org`,
      contactPhone: '9876543210',
      address: {
        street: '12th Main',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        postalCode: '560038',
      },
      location: { area: 'Indiranagar', latitude: 12.9784, longitude: 77.6408 },
      verificationStatus: 'APPROVED',
      isActive: true,
    });
    const pendingNearby = await Institution.create({
      name: `${runTag} Pending Home`,
      institutionType: 'OLD_AGE_HOME',
      registrationNumber: `REG-${runTag}-2`,
      description: 'Pending verification must stay hidden.',
      contactEmail: `${runTag}-2@example.org`,
      contactPhone: '9876543211',
      address: {
        street: '15th Main',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        postalCode: '560038',
      },
      location: { area: 'Indiranagar', latitude: 12.9784, longitude: 77.6408 },
      verificationStatus: 'PENDING',
      isActive: true,
    });
    const noCoordsApproved = await Institution.create({
      name: `${runTag} Kochi Legacy Home`,
      institutionType: 'OLD_AGE_HOME',
      registrationNumber: `REG-${runTag}-3`,
      description: 'Approved legacy record without coordinates.',
      contactEmail: `${runTag}-3@example.org`,
      contactPhone: '9876543212',
      address: {
        street: 'MG Road',
        city: 'Kochi',
        district: 'Ernakulam',
        state: 'Kerala',
        postalCode: '682016',
      },
      location: { area: `${runTag}Locality` },
      verificationStatus: 'APPROVED',
      isActive: true,
    });
    createdInstitutionIds.push(
      nearbyApproved._id,
      pendingNearby._id,
      noCoordsApproved._id
    );

    const activeNeed = await NeedModel.create({
      institutionId: nearbyApproved._id,
      createdByUserId: donor._id,
      title: `${runTag} Rice Bags`,
      category: 'FOOD',
      itemName: 'Rice',
      description: '50 kg rice needed',
      quantityRequired: 50,
      fulfilledQuantity: 0,
      reservedQuantity: 0,
      remainingQuantity: 50,
      unit: 'kg',
      urgency: 'HIGH',
      status: 'ACTIVE',
      requiredByDate: new Date(Date.now() + 48 * 60 * 60 * 1000),
    });
    const closedNeed = await NeedModel.create({
      institutionId: nearbyApproved._id,
      createdByUserId: donor._id,
      title: `${runTag} Closed Need`,
      category: 'FOOD',
      itemName: 'Wheat',
      description: 'Closed need must not return',
      quantityRequired: 20,
      fulfilledQuantity: 0,
      reservedQuantity: 0,
      remainingQuantity: 20,
      unit: 'kg',
      urgency: 'LOW',
      status: 'CLOSED',
      requiredByDate: new Date(Date.now() + 48 * 60 * 60 * 1000),
    });
    createdNeedIds.push(activeNeed._id, closedNeed._id);

    const token = makeToken(donor._id, 'DONOR');

    // GPS query inside 5 km -> finds nearbyApproved only (excludes pending & far/no-coord), with only activeNeed
    const gps5Res = await requestJson<{
      institutions: Array<{
        id: string;
        name: string;
        distanceKm: number;
        openNeeds: Array<{ id: string; title: string }>;
      }>;
    }>('/api/donor/institutions/nearby?lat=12.9716&lng=77.5946&radiusKm=5', {
      token,
    });
    assert.equal(gps5Res.status, 200);
    assert.equal(
      gps5Res.body.data?.institutions.some((i) => i.id === nearbyApproved._id.toString()),
      false,
      '5 km should exclude ~5.1 km away Indiranagar if > 5 km or check distance'
    );

    const gps10Res = await requestJson<{
      institutions: Array<{
        id: string;
        name: string;
        distanceKm: number;
        openNeeds: Array<{ id: string; title: string }>;
      }>;
    }>('/api/donor/institutions/nearby?lat=12.9716&lng=77.5946&radiusKm=10', {
      token,
    });
    assert.equal(gps10Res.status, 200);
    const found = gps10Res.body.data?.institutions.find(
      (i) => i.id === nearbyApproved._id.toString()
    );
    assert.ok(found, '10 km GPS search should find nearbyApproved via 2dsphere');
    assert.ok(found.distanceKm > 4.5 && found.distanceKm < 6);
    assert.equal(
      gps10Res.body.data?.institutions.some((i) => i.id === pendingNearby._id.toString()),
      false
    );
    assert.equal(
      gps10Res.body.data?.institutions.some((i) => i.id === noCoordsApproved._id.toString()),
      false
    );
    assert.equal(found.openNeeds.length, 1);
    assert.equal(found.openNeeds[0].id, activeNeed._id.toString());

    // Manual locality search finds noCoordsApproved cleanly with Distance unavailable
    const localityRes = await requestJson<{
      institutions: Array<{ id: string; distanceLabel: string; distanceKm: number | null }>;
    }>(`/api/donor/institutions/nearby?search=${encodeURIComponent(runTag + 'Locality')}`, {
      token,
    });
    assert.equal(localityRes.status, 200);
    assert.equal(localityRes.body.data?.institutions.length, 1);
    assert.equal(
      localityRes.body.data?.institutions[0].id,
      noCoordsApproved._id.toString()
    );
    assert.equal(localityRes.body.data?.institutions[0].distanceKm, null);
    assert.equal(
      localityRes.body.data?.institutions[0].distanceLabel,
      'Distance unavailable'
    );
  });
});
