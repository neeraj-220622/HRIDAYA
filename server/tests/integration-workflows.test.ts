import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import test, { after, before, describe, mock } from 'node:test';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import mongoose, { Types } from 'mongoose';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { NeedModel } from '../src/features/institution/i-need.model';
import { Notification } from '../src/features/notifications/notification.model';
import { createNotificationSafe } from '../src/features/notifications/notification.service';
import { FoodOffer } from '../src/features/restaurant/r-food-offer.model';
import { SupportTicket } from '../src/features/support/support.model';
import { Donation } from '../src/models/donation.model';
import { EmailVerification } from '../src/models/emailVerification.model';
import { Institution } from '../src/models/institution.model';
import { Restaurant } from '../src/models/restaurant.model';
import { User, type UserRole } from '../src/models/user.model';
import { emailDeliveryStore } from '../src/services/email.service';
import {
  calculateHaversineDistanceKm,
  extractCoordinatesFromTextOrUrl,
  formatDistanceLabel,
  isValidCoordinates,
} from '../src/services/location.service';
import { expireOverdueNeeds } from '../src/services/needExpiry.service';
import { parseIstDeadline } from '../src/utils/istTime';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const RUN_TAG = `qa-workflows-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
const ISOLATED_DB_NAME = 'hridaya_test';

function signToken(userId: string, role: UserRole): string {
  const secret = process.env.JWT_SECRET || env.JWT_SECRET;
  return jwt.sign({ role }, secret, {
    subject: userId,
    expiresIn: '1h',
  });
}

async function requestJson<T = unknown>(
  baseUrl: string,
  endpointPath: string,
  options: RequestInit & { token?: string } = {}
): Promise<{ status: number; body: { success?: boolean; message?: string; code?: string; data?: T } }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    ...((options.headers as Record<string, string>) ?? {}),
  };

  const response = await fetch(`${baseUrl}${endpointPath}`, {
    ...options,
    headers,
  });
  const text = await response.text();
  let parsed: { success?: boolean; message?: string; code?: string; data?: T } = {};
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { message: text };
  }
  return { status: response.status, body: parsed };
}

describe('Haversine Distance & IST Timezone Pure Utilities', () => {
  test('calculates real Haversine distance and formats meters vs km without fake defaults', () => {
    // MG Road Bengaluru -> Koramangala (~5 km)
    const distKm = calculateHaversineDistanceKm(
      { latitude: 12.9716, longitude: 77.5946 },
      { latitude: 12.9352, longitude: 77.6245 }
    );
    assert.ok(typeof distKm === 'number');
    assert.ok(distKm > 4 && distKm < 6.5, `Expected ~5.2 km, got ${distKm}`);
    assert.match(formatDistanceLabel(distKm), /^\d+(\.\d)? km$/);

    // Nearby (~500m) -> formatted in meters
    const shortKm = calculateHaversineDistanceKm(
      { latitude: 12.9716, longitude: 77.5946 },
      { latitude: 12.9756, longitude: 77.5946 }
    );
    assert.ok(typeof shortKm === 'number' && shortKm < 1);
    assert.match(formatDistanceLabel(shortKm), /^\d+ m$/);

    // Missing / invalid coordinates never return fake default (never 2.5 or 4)
    assert.equal(calculateHaversineDistanceKm(null, { latitude: 12.9, longitude: 77.6 }), null);
    assert.equal(calculateHaversineDistanceKm({ latitude: 0, longitude: 0 }, { latitude: 12.9, longitude: 77.6 }), null);
    assert.equal(calculateHaversineDistanceKm({ latitude: 95, longitude: 77.6 }, { latitude: 12.9, longitude: 77.6 }), null);
    assert.equal(isValidCoordinates(0, 0), false);
    assert.equal(isValidCoordinates(-91, 77), false);
    assert.equal(formatDistanceLabel(null), 'Distance unavailable');
  });

  test('extracts coordinates from map URLs and converts IST deadlines accurately', () => {
    const coords = extractCoordinatesFromTextOrUrl(
      'https://maps.google.com/?q=12.9716,77.5946'
    );
    assert.deepEqual(coords, { latitude: 12.9716, longitude: 77.5946 });

    const utcDate = parseIstDeadline('2026-12-25', '18:30');
    assert.equal(utcDate.toISOString(), '2026-12-25T13:00:00.000Z');
  });
});

describe('End-to-End Multi-Item, Distance, Notifications, Expiry, History, Cancel & Pickup Workflows (isolated hridaya_test DB)', () => {
  let server: http.Server | null = null;
  let baseUrl = '';
  let dbConnected = false;

  const createdUserIds: Types.ObjectId[] = [];
  const createdInstitutionIds: Types.ObjectId[] = [];
  const createdRestaurantIds: Types.ObjectId[] = [];
  const createdNeedIds: Types.ObjectId[] = [];
  const createdDonationIds: Types.ObjectId[] = [];
  const createdOfferIds: Types.ObjectId[] = [];

  before(async () => {
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri) {
      return;
    }

    await mongoose.connect(uri, {
      dbName: ISOLATED_DB_NAME,
      serverSelectionTimeoutMS: 8000,
    });
    assert.equal(mongoose.connection.db?.databaseName, ISOLATED_DB_NAME);
    dbConnected = true;

    await Promise.all([
      NeedModel.init(),
      Donation.init(),
      FoodOffer.init(),
      Notification.init(),
      EmailVerification.init(),
      SupportTicket.init(),
    ]);

    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server!.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to start test HTTP server');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      const closeServer = new Promise<void>((resolve) => server!.close(() => resolve()));
      server.closeAllConnections();
      await closeServer;
    }
    if (dbConnected) {
      try {
        await Promise.all([
          Notification.deleteMany({ recipientUserId: { $in: createdUserIds } }),
          EmailVerification.deleteMany({ userId: { $in: createdUserIds } }),
          SupportTicket.deleteMany({ userId: { $in: createdUserIds } }),
          Donation.deleteMany({ _id: { $in: createdDonationIds } }),
          FoodOffer.deleteMany({ _id: { $in: createdOfferIds } }),
          NeedModel.deleteMany({ _id: { $in: createdNeedIds } }),
          Institution.deleteMany({ _id: { $in: createdInstitutionIds } }),
          Restaurant.deleteMany({ _id: { $in: createdRestaurantIds } }),
          User.deleteMany({ _id: { $in: createdUserIds } }),
        ]);
      } finally {
        await mongoose.disconnect();
      }
    }
  });

  test('Multi-item fulfilment, concurrent over-fulfilment prevention, food-only restaurant filter, grouped history & notifications', async (t) => {
    if (!dbConnected) {
      t.skip('MONGODB_URI not configured for isolated DB test');
      return;
    }

    const instRep = await User.create({
      name: `${RUN_TAG} Inst Rep`,
      email: `${RUN_TAG}-inst@example.com`,
      phone: '9876543210',
      passwordHash: 'hash',
      role: 'INSTITUTION_REPRESENTATIVE',
      isActive: true,
    });
    const donorA = await User.create({
      name: `${RUN_TAG} Donor A`,
      email: `${RUN_TAG}-donora@example.com`,
      phone: '9876543211',
      passwordHash: 'hash',
      role: 'DONOR',
      isActive: true,
      location: { area: 'Indiranagar', latitude: 12.9784, longitude: 77.6408 },
    });
    const donorB = await User.create({
      name: `${RUN_TAG} Donor B`,
      email: `${RUN_TAG}-donorb@example.com`,
      phone: '9876543212',
      passwordHash: 'hash',
      role: 'DONOR',
      isActive: true,
    });
    const restUser = await User.create({
      name: `${RUN_TAG} Rest User`,
      email: `${RUN_TAG}-rest@example.com`,
      phone: '9876543213',
      passwordHash: 'hash',
      role: 'RESTAURANT_REPRESENTATIVE',
      isActive: true,
    });
    const outsiderUser = await User.create({
      name: `${RUN_TAG} Outsider`,
      email: `${RUN_TAG}-out@example.com`,
      phone: '9876543214',
      passwordHash: 'hash',
      role: 'DONOR',
      isActive: true,
    });
    createdUserIds.push(instRep._id, donorA._id, donorB._id, restUser._id, outsiderUser._id);

    const institution = await Institution.create({
      name: `${RUN_TAG} Hope Home`,
      institutionType: 'ORPHANAGE',
      registrationNumber: `REG-${RUN_TAG.toUpperCase()}`,
      description: 'Verified orphanage with coordinates in Koramangala Bengaluru.',
      contactEmail: `${RUN_TAG}-contact@example.com`,
      contactPhone: '9876543215',
      residentCapacity: 80,
      address: {
        street: '100 Feet Rd',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        postalCode: '560034',
        country: 'India',
      },
      location: {
        area: 'Koramangala',
        latitude: 12.9352,
        longitude: 77.6245,
      },
      representatives: [instRep._id],
      representativeProfile: {
        userId: instRep._id,
        designation: 'Director',
        contactPhone: '9876543210',
      },
      verificationStatus: 'APPROVED',
      declarationAccepted: true,
      isActive: true,
    });
    createdInstitutionIds.push(institution._id);

    const restaurant = await Restaurant.create({
      userId: restUser._id,
      restaurantName: `${RUN_TAG} Green Kitchen`,
      businessType: 'Restaurant',
      ownerName: 'Chef Owner',
      ownerFullName: 'Chef Owner',
      numberOfOutlets: 1,
      mobileNumber: '9876543216',
      doorNumber: '12',
      street: 'Church Street',
      city: 'Bengaluru',
      district: 'Bengaluru Urban',
      state: 'Karnataka',
      pinCode: '560001',
      mapLocation: '12.9716,77.5946',
      location: { area: 'MG Road', latitude: 12.9716, longitude: 77.5946 },
      fssaiNumber: `${Math.floor(10000000000000 + Math.random() * 89999999999999)}`,
      fssaiCategory: 'State Licence',
      fssaiCertificateDocumentId: new Types.ObjectId(),
      ownerIdentityDocumentId: new Types.ObjectId(),
      applicationStatus: 'APPROVED',
    });
    createdRestaurantIds.push(restaurant._id);

    const instToken = signToken(instRep._id.toString(), 'INSTITUTION_REPRESENTATIVE');
    const donorAToken = signToken(donorA._id.toString(), 'DONOR');
    const donorBToken = signToken(donorB._id.toString(), 'DONOR');
    const restToken = signToken(restUser._id.toString(), 'RESTAURANT_REPRESENTATIVE');
    const outsiderToken = signToken(outsiderUser._id.toString(), 'DONOR');

    // 1. Institution creates Multi-Item Request HR-102 + separate Request #2
    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const createNeedRes = await requestJson<{
      need: {
        id: string;
        isMultiItem: boolean;
        items: Array<{ id: string; itemName: string; category: string; quantityRequired: number; availableQuantity: number }>;
      };
    }>(baseUrl, '/api/institutions/needs', {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({
        title: `${RUN_TAG} Monthly Ration & Books Bundle`,
        description: 'Essential rations and stationery items required this week.',
        urgency: 'HIGH',
        requiredByDate: futureDate,
        requiredByTime: '20:30',
        items: [
          { itemName: 'Sona Masoori Rice', category: 'FOOD', quantityRequired: 50, unit: 'kg' },
          { itemName: 'School Notebooks', category: 'EDUCATION', quantityRequired: 100, unit: 'pieces' },
          { itemName: 'Cooking Oil', category: 'GROCERIES', quantityRequired: 20, unit: 'litres' },
        ],
      }),
    });
    assert.equal(createNeedRes.status, 201);
    const need1 = createNeedRes.body.data!.need;
    createdNeedIds.push(new Types.ObjectId(need1.id));
    assert.equal(need1.isMultiItem, true);
    assert.equal(need1.items.length, 3);
    const riceItem = need1.items.find((i) => i.itemName === 'Sona Masoori Rice')!;
    const notebooksItem = need1.items.find((i) => i.itemName === 'School Notebooks')!;
    const oilItem = need1.items.find((i) => i.itemName === 'Cooking Oil')!;

    const createNeed2Res = await requestJson<{ need: { id: string } }>(
      baseUrl,
      '/api/institutions/needs',
      {
        method: 'POST',
        token: instToken,
        body: JSON.stringify({
          title: `${RUN_TAG} Winter Blankets Separate Request`,
          description: 'Warm woollen blankets for senior residents.',
          urgency: 'MEDIUM',
          requiredByDate: futureDate,
          items: [{ itemName: 'Blankets', category: 'CLOTHING', quantityRequired: 30, unit: 'pieces' }],
        }),
      }
    );
    assert.equal(createNeed2Res.status, 201);
    const need2Id = createNeed2Res.body.data!.need.id;
    createdNeedIds.push(new Types.ObjectId(need2Id));

    // 2. Verify Donor Distance Calculation (Real Haversine for Donor A vs 'Distance unavailable' for Donor B)
    const wsDonorA = await requestJson<{
      needs: Array<{ id: string; distanceKm: number | null; distanceLabel: string }>;
    }>(baseUrl, '/api/donor/workspace', { token: donorAToken });
    assert.equal(wsDonorA.status, 200);
    const matchedNeedA = wsDonorA.body.data!.needs.find((n) => n.id === need1.id)!;
    assert.ok(matchedNeedA.distanceKm !== null && matchedNeedA.distanceKm > 3 && matchedNeedA.distanceKm < 8);
    assert.match(matchedNeedA.distanceLabel, /km$/);

    const wsDonorB = await requestJson<{
      needs: Array<{ id: string; distanceKm: number | null; distanceLabel: string }>;
    }>(baseUrl, '/api/donor/workspace', { token: donorBToken });
    assert.equal(wsDonorB.status, 200);
    const matchedNeedB = wsDonorB.body.data!.needs.find((n) => n.id === need1.id)!;
    assert.equal(matchedNeedB.distanceKm, null);
    assert.equal(matchedNeedB.distanceLabel, 'Distance unavailable');

    // 3. Multi-donor fulfilment on Rice item & unit mismatch guard
    const badUnitRes = await requestJson(baseUrl, '/api/donor/donations', {
      method: 'POST',
      token: donorAToken,
      body: JSON.stringify({
        donationKind: 'NEED_FULFILMENT',
        needId: need1.id,
        needItemId: riceItem.id,
        unit: 'pieces',
        quantity: 10,
        contributionType: 'INDIVIDUAL',
      }),
    });
    assert.equal(badUnitRes.status, 400);

    const d1Res = await requestJson<{ donation: { id: string; needItemId: string } }>(
      baseUrl,
      '/api/donor/donations',
      {
        method: 'POST',
        token: donorAToken,
        body: JSON.stringify({
          donationKind: 'NEED_FULFILMENT',
          needId: need1.id,
          needItemId: riceItem.id,
          unit: 'kg',
          quantity: 20,
          contributionType: 'INDIVIDUAL',
        }),
      }
    );
    assert.equal(d1Res.status, 201);
    const donation1Id = d1Res.body.data!.donation.id;
    createdDonationIds.push(new Types.ObjectId(donation1Id));
    assert.equal(d1Res.body.data!.donation.needItemId, riceItem.id);

    const d2Res = await requestJson<{ donation: { id: string } }>(
      baseUrl,
      '/api/donor/donations',
      {
        method: 'POST',
        token: donorBToken,
        body: JSON.stringify({
          donationKind: 'NEED_FULFILMENT',
          needId: need1.id,
          needItemId: riceItem.id,
          quantity: 35,
          contributionType: 'INDIVIDUAL',
        }),
      }
    );
    assert.equal(d2Res.status, 201);
    const donation2Id = d2Res.body.data!.donation.id;
    createdDonationIds.push(new Types.ObjectId(donation2Id));

    // Donation submission alone MUST NOT reserve capacity yet
    const midNeedRes = await requestJson<{
      need: { items: Array<{ id: string; reservedQuantity: number; availableQuantity: number }> };
    }>(baseUrl, `/api/institutions/needs/${need1.id}`, { token: instToken });
    const midRice = midNeedRes.body.data!.need.items.find((i) => i.id === riceItem.id)!;
    assert.equal(midRice.reservedQuantity, 0);
    assert.equal(midRice.availableQuantity, 50);

    // Concurrent/back-to-back acceptance: first 20 kg succeeds; second 35 kg fails 409 (only 30 left!)
    const accept1 = await requestJson(
      baseUrl,
      `/api/institutions/contributions/${donation1Id}/accept`,
      { method: 'PATCH', token: instToken }
    );
    assert.equal(accept1.status, 200);

    const accept2 = await requestJson(
      baseUrl,
      `/api/institutions/contributions/${donation2Id}/accept`,
      { method: 'PATCH', token: instToken }
    );
    assert.equal(accept2.status, 409);

    // Verify independent item balances: Rice reserved=20, Notebooks still untouched (100), Oil untouched (20)
    const afterAcceptNeed = await requestJson<{
      need: { items: Array<{ id: string; reservedQuantity: number; fulfilledQuantity: number; availableQuantity: number }> };
    }>(baseUrl, `/api/institutions/needs/${need1.id}`, { token: instToken });
    const riceAfterAccept = afterAcceptNeed.body.data!.need.items.find((i) => i.id === riceItem.id)!;
    const notebooksAfterAccept = afterAcceptNeed.body.data!.need.items.find((i) => i.id === notebooksItem.id)!;
    const oilAfterAccept = afterAcceptNeed.body.data!.need.items.find((i) => i.id === oilItem.id)!;
    assert.equal(riceAfterAccept.reservedQuantity, 20);
    assert.equal(riceAfterAccept.availableQuantity, 30);
    assert.equal(notebooksAfterAccept.availableQuantity, 100);
    assert.equal(oilAfterAccept.availableQuantity, 20);

    // Receipt confirmation on d1 converts reserved -> fulfilled
    const receiptRes = await requestJson(
      baseUrl,
      `/api/institutions/contributions/${donation1Id}/confirm-receipt`,
      {
        method: 'PATCH',
        token: instToken,
        body: JSON.stringify({ receivedQuantity: 20, receiptNotes: 'Verified fresh sacks.' }),
      }
    );
    assert.equal(receiptRes.status, 200);

    const afterReceiptNeed = await requestJson<{
      need: { items: Array<{ id: string; reservedQuantity: number; fulfilledQuantity: number; availableQuantity: number }> };
    }>(baseUrl, `/api/institutions/needs/${need1.id}`, { token: instToken });
    const riceAfterReceipt = afterReceiptNeed.body.data!.need.items.find((i) => i.id === riceItem.id)!;
    assert.equal(riceAfterReceipt.reservedQuantity, 0);
    assert.equal(riceAfterReceipt.fulfilledQuantity, 20);
    assert.equal(riceAfterReceipt.availableQuantity, 30);

    // 4. Notifications Persistence & Offline Polling + Deduplication
    const dupNotif1 = await createNotificationSafe({
      recipientUserId: donorA._id,
      eventKey: `dedup-test-${RUN_TAG}`,
      eventType: 'CONTRIBUTION_ACCEPTED',
      toastType: 'SUCCESS',
      title: 'Dedup test',
      message: 'Should appear only once.',
    });
    const dupNotif2 = await createNotificationSafe({
      recipientUserId: donorA._id,
      eventKey: `dedup-test-${RUN_TAG}`,
      eventType: 'CONTRIBUTION_ACCEPTED',
      toastType: 'SUCCESS',
      title: 'Dedup test',
      message: 'Should appear only once.',
    });
    assert.ok(dupNotif1 && dupNotif2 && dupNotif1.id === dupNotif2.id);

    const donorNotifs = await requestJson<{
      notifications: Array<{ id: string; eventType: string; isRead: boolean }>;
      unreadCount: number;
    }>(baseUrl, '/api/notifications', { token: donorAToken });
    assert.equal(donorNotifs.status, 200);
    assert.ok(donorNotifs.body.data!.notifications.some((n) => n.eventType === 'CONTRIBUTION_ACCEPTED'));
    assert.ok(donorNotifs.body.data!.notifications.some((n) => n.eventType === 'RECEIPT_CONFIRMED'));

    // Cross-user read mark rejected
    const targetNotifId = donorNotifs.body.data!.notifications[0].id;
    const crossRead = await requestJson(
      baseUrl,
      `/api/notifications/${targetNotifId}/read`,
      { method: 'PATCH', token: outsiderToken }
    );
    assert.equal(crossRead.status, 404);

    // 5. Restaurant Matching Filter (Food/Groceries ONLY; NEVER Notebooks/Clothing!) + Controlled Cancel
    const restMatch = await requestJson<{
      needs: Array<{ targetNeedId: string; targetNeedItemId: string | null; itemName: string; category: string; distanceKm: number | null }>;
    }>(baseUrl, '/api/food-offers/matching-needs', { token: restToken });
    assert.equal(restMatch.status, 200);
    const matchingForNeed1 = restMatch.body.data!.needs.filter((n) => n.targetNeedId === need1.id);
    assert.ok(matchingForNeed1.some((n) => n.category === 'FOOD'));
    assert.ok(matchingForNeed1.some((n) => n.category === 'GROCERIES'));
    assert.equal(matchingForNeed1.some((n) => n.category === 'EDUCATION'), false);
    assert.ok(matchingForNeed1.every((n) => typeof n.distanceKm === 'number' && n.distanceKm > 0));

    // Restaurant offer targeting EDUCATION item directly -> blocked with 400
    const nonFoodOfferRes = await requestJson(baseUrl, '/api/food-offers', {
      method: 'POST',
      token: restToken,
      body: JSON.stringify({
        itemName: 'Cooked Dal Rice',
        foodCategory: 'COOKED_MEALS',
        quantity: 20,
        unit: 'Meals',
        description: 'Fresh cooked meal trays available immediately.',
        preparedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
        availableUntil: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
        storageType: 'HOT_HELD',
        storageTemperatureCelsius: 68,
        sealedPackaging: true,
        targetNeedId: need1.id,
        targetNeedItemId: notebooksItem.id,
      }),
    });
    assert.equal(nonFoodOfferRes.status, 400);

    // Valid Food Offer -> Accept -> Cancel requires reason -> Cancelled cleanly
    const validOfferRes = await requestJson<{ offer: { id: string } }>(
      baseUrl,
      '/api/food-offers',
      {
        method: 'POST',
        token: restToken,
        body: JSON.stringify({
          itemName: 'Sunflower Cooking Oil Cans',
          foodCategory: 'PACKED_FOOD',
          quantity: 10,
          unit: 'Kg',
          description: 'Sealed cooking oil supplies available for immediate pickup.',
          availableUntil: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
          storageType: 'AMBIENT_SEALED',
          sealedPackaging: true,
          targetNeedId: need1.id,
          targetNeedItemId: oilItem.id,
        }),
      }
    );
    assert.equal(validOfferRes.status, 201);
    const offerId = validOfferRes.body.data!.offer.id;
    createdOfferIds.push(new Types.ObjectId(offerId));

    const acceptOffer = await requestJson(
      baseUrl,
      `/api/food-offers/${offerId}/accept`,
      { method: 'PATCH', token: instToken, body: JSON.stringify({ acceptedQuantity: 10 }) }
    );
    assert.equal(acceptOffer.status, 200);

    const cancelWithoutReason = await requestJson(
      baseUrl,
      `/api/food-offers/${offerId}/cancel`,
      { method: 'PATCH', token: restToken, body: JSON.stringify({}) }
    );
    assert.equal(cancelWithoutReason.status, 400);

    const cancelWithReason = await requestJson<{
      offer: { offerStatus: string; cancelledAt: string; cancellationReason: string };
    }>(baseUrl, `/api/food-offers/${offerId}/cancel`, {
      method: 'PATCH',
      token: restToken,
      body: JSON.stringify({ reason: 'Kitchen freezer compressor failure.' }),
    });
    assert.equal(cancelWithReason.status, 200);
    assert.equal(cancelWithReason.body.data!.offer.offerStatus, 'CANCELLED');
    assert.equal(
      cancelWithReason.body.data!.offer.cancellationReason,
      'Kitchen freezer compressor failure.'
    );

    // 6. Mutual Two-Party Pickup Coordination on Donation 2 (after resetting status or creating Donation 3)
    const d3Res = await requestJson<{ donation: { id: string } }>(
      baseUrl,
      '/api/donor/donations',
      {
        method: 'POST',
        token: donorAToken,
        body: JSON.stringify({
          donationKind: 'NEED_FULFILMENT',
          needId: need2Id,
          quantity: 10,
          contributionType: 'INDIVIDUAL',
        }),
      }
    );
    assert.equal(d3Res.status, 201);
    const donation3Id = d3Res.body.data!.donation.id;
    createdDonationIds.push(new Types.ObjectId(donation3Id));

    await requestJson(baseUrl, `/api/institutions/contributions/${donation3Id}/accept`, {
      method: 'PATCH',
      token: instToken,
    });

    // Donor proposes v1
    const prop1 = await requestJson<{
      coordination: { status: string; currentVersion: number; awaitingResponseFrom: string };
    }>(baseUrl, `/api/pickup/donation/${donation3Id}/propose`, {
      method: 'POST',
      token: donorAToken,
      body: JSON.stringify({
        method: 'DELIVER_BY_DONOR',
        scheduledDate: futureDate,
        scheduledTimeSlot: '11:00 AM – 01:00 PM IST',
        pickupLocation: 'Main Campus Gate 2',
      }),
    });
    assert.equal(prop1.status, 200);
    assert.equal(prop1.body.data!.coordination.status, 'PROPOSED');
    assert.equal(prop1.body.data!.coordination.currentVersion, 1);

    // Anti self-accept guard -> 403
    const selfAccept = await requestJson(
      baseUrl,
      `/api/pickup/donation/${donation3Id}/respond`,
      {
        method: 'POST',
        token: donorAToken,
        body: JSON.stringify({ action: 'ACCEPT', proposalVersion: 1 }),
      }
    );
    assert.equal(selfAccept.status, 403);

    // Unauthorized outsider -> 403
    const outsiderPickup = await requestJson(
      baseUrl,
      `/api/pickup/donation/${donation3Id}`,
      { token: outsiderToken }
    );
    assert.equal(outsiderPickup.status, 403);

    // Institution rejects v1 -> REJECTED with reason
    const rejectV1 = await requestJson<{
      coordination: { status: string };
    }>(baseUrl, `/api/pickup/donation/${donation3Id}/respond`, {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({
        action: 'REJECT',
        proposalVersion: 1,
        rejectionReason: 'Gate closed during lunch break.',
      }),
    });
    assert.equal(rejectV1.status, 200);
    assert.equal(rejectV1.body.data!.coordination.status, 'REJECTED');

    // Institution proposes v2 -> Donor confirms v2 -> Status CONFIRMED
    const prop2 = await requestJson(
      baseUrl,
      `/api/pickup/donation/${donation3Id}/propose`,
      {
        method: 'POST',
        token: instToken,
        body: JSON.stringify({
          method: 'INSTITUTION_PICKUP',
          scheduledDate: futureDate,
          scheduledTimeSlot: '04:00 PM – 06:00 PM IST',
          pickupLocation: 'Donation Desk',
        }),
      }
    );
    assert.equal(prop2.status, 200);

    // Stale version response -> 409
    const staleResp = await requestJson(
      baseUrl,
      `/api/pickup/donation/${donation3Id}/respond`,
      {
        method: 'POST',
        token: donorAToken,
        body: JSON.stringify({ action: 'ACCEPT', proposalVersion: 1 }),
      }
    );
    assert.equal(staleResp.status, 409);

    const confirmV2 = await requestJson<{
      coordination: { status: string; confirmedDetails: { proposalVersion: number } };
    }>(baseUrl, `/api/pickup/donation/${donation3Id}/respond`, {
      method: 'POST',
      token: donorAToken,
      body: JSON.stringify({ action: 'ACCEPT', proposalVersion: 2 }),
    });
    assert.equal(confirmV2.status, 200);
    assert.equal(confirmV2.body.data!.coordination.status, 'CONFIRMED');
    assert.equal(confirmV2.body.data!.coordination.confirmedDetails.proposalVersion, 2);

    // Handover stages: PICKUP_IN_PROGRESS -> PICKED_UP -> DELIVERED (separate from Receipt Confirmation!)
    await requestJson(baseUrl, `/api/pickup/donation/${donation3Id}/stage`, {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({ stage: 'PICKUP_IN_PROGRESS' }),
    });
    await requestJson(baseUrl, `/api/pickup/donation/${donation3Id}/stage`, {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({ stage: 'PICKED_UP' }),
    });
    const deliveredStage = await requestJson<{
      coordination: { status: string; recordStatus: string; completedAt: string | null };
    }>(baseUrl, `/api/pickup/donation/${donation3Id}/stage`, {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({ stage: 'DELIVERED' }),
    });
    assert.equal(deliveredStage.status, 200);
    assert.equal(deliveredStage.body.data!.coordination.status, 'DELIVERED');
    assert.equal(deliveredStage.body.data!.coordination.recordStatus, 'DELIVERED');
    assert.equal(deliveredStage.body.data!.coordination.completedAt, null);

    // 7. Grouped History Isolation per Request
    const groupedHistRes = await requestJson<{
      requestHistories: Array<{
        requestId: string;
        events: Array<{ requestId: string; referenceId: string }>;
      }>;
    }>(baseUrl, '/api/institutions/history', { token: instToken });
    assert.equal(groupedHistRes.status, 200);
    const req1Hist = groupedHistRes.body.data!.requestHistories.find((g) => g.requestId === need1.id)!;
    const req2Hist = groupedHistRes.body.data!.requestHistories.find((g) => g.requestId === need2Id)!;
    assert.ok(req1Hist && req2Hist);
    assert.ok(req1Hist.events.every((e) => e.requestId === need1.id));
    assert.ok(req2Hist.events.every((e) => e.requestId === need2Id));
    assert.equal(req1Hist.events.some((e) => e.referenceId === donation3Id), false);
    assert.equal(req2Hist.events.some((e) => e.referenceId === donation1Id), false);

    // 8. Automatic Need Expiry (overdue active becomes EXPIRED; overdue FULFILLED stays FULFILLED; accepted pledge preserved!)
    const expiredNeedDoc = await NeedModel.create({
      institutionId: institution._id,
      createdByUserId: instRep._id,
      title: `${RUN_TAG} Overdue Unfulfilled Need`,
      category: 'ESSENTIALS',
      itemName: 'Torches',
      description: 'Should automatically expire when past requiredByDate.',
      quantityRequired: 10,
      fulfilledQuantity: 0,
      reservedQuantity: 5,
      remainingQuantity: 10,
      unit: 'pieces',
      urgency: 'HIGH',
      status: 'ACTIVE',
      requiredByDate: new Date(Date.now() - 60 * 60 * 1000),
    });
    const fulfilledPastDoc = await NeedModel.create({
      institutionId: institution._id,
      createdByUserId: instRep._id,
      title: `${RUN_TAG} Overdue Already Fulfilled Need`,
      category: 'ESSENTIALS',
      itemName: 'Bottles',
      description: 'Should remain FULFILLED when deadline passes.',
      quantityRequired: 5,
      fulfilledQuantity: 5,
      reservedQuantity: 0,
      remainingQuantity: 0,
      unit: 'pieces',
      urgency: 'LOW',
      status: 'ACTIVE',
      requiredByDate: new Date(Date.now() - 60 * 60 * 1000),
    });
    createdNeedIds.push(expiredNeedDoc._id, fulfilledPastDoc._id);

    const expirySummary = await expireOverdueNeeds(new Date());
    assert.ok(expirySummary.expiredCount >= 1);

    const refreshedExpired = await NeedModel.findById(expiredNeedDoc._id);
    const refreshedFulfilled = await NeedModel.findById(fulfilledPastDoc._id);
    assert.equal(refreshedExpired?.status, 'EXPIRED');
    assert.equal(refreshedFulfilled?.status, 'FULFILLED');

    // Donor attempting to contribute to expired request gets 409 NEED_EXPIRED
    const expiredContribute = await requestJson(baseUrl, '/api/donor/donations', {
      method: 'POST',
      token: donorAToken,
      body: JSON.stringify({
        donationKind: 'NEED_FULFILMENT',
        needId: expiredNeedDoc._id.toString(),
        quantity: 2,
        contributionType: 'INDIVIDUAL',
      }),
    });
    assert.equal(expiredContribute.status, 409);
    assert.equal(expiredContribute.body.code, 'NEED_EXPIRED');

    // 9. Institution History Active vs Inactive Segregation + Direct Offers Separation
    const freshActiveNeedRes = await requestJson<{ need: { id: string } }>(
      baseUrl,
      '/api/institutions/needs',
      {
        method: 'POST',
        token: instToken,
        body: JSON.stringify({
          title: `${RUN_TAG} Brand New Active Request`,
          description: 'Newly published hygiene kits request for residents.',
          urgency: 'MEDIUM',
          requiredByDate: futureDate,
          items: [{ itemName: 'Hygiene Kits', category: 'HYGIENE', quantityRequired: 25, unit: 'kits' }],
        }),
      }
    );
    assert.equal(freshActiveNeedRes.status, 201);
    const freshActiveNeedId = freshActiveNeedRes.body.data!.need.id;
    createdNeedIds.push(new Types.ObjectId(freshActiveNeedId));

    // Also record a Direct Offer so directOfferHistory separation is verified end-to-end
    const directRes = await requestJson<{ donation: { id: string } }>(
      baseUrl,
      '/api/donor/donations',
      {
        method: 'POST',
        token: donorAToken,
        body: JSON.stringify({
          donationKind: 'DIRECT_OFFER',
          institutionId: institution._id.toString(),
          itemName: 'Board Games Box',
          category: 'OTHER',
          unit: 'boxes',
          description: 'Gently used board games for community hall.',
          preferredDeliveryMethod: 'DELIVER_BY_DONOR',
          quantity: 3,
          contributionType: 'INDIVIDUAL',
        }),
      }
    );
    assert.equal(directRes.status, 201);
    const directDonationId = directRes.body.data!.donation.id;
    createdDonationIds.push(new Types.ObjectId(directDonationId));

    await requestJson(
      baseUrl,
      `/api/institutions/contributions/${directDonationId}/accept`,
      { method: 'PATCH', token: instToken }
    );

    // Manually close need2Id -> must immediately move from Active to Inactive while preserving all donation3Id events
    const closeNeed2Res = await requestJson<{
      need: { id: string; status: string; closedAt: string | null };
    }>(baseUrl, `/api/institutions/needs/${need2Id}/close`, {
      method: 'PATCH',
      token: instToken,
      body: JSON.stringify({ reason: 'Fulfilled locally by volunteers.' }),
    });
    assert.equal(closeNeed2Res.status, 200);
    assert.equal(closeNeed2Res.body.data!.need.status, 'CLOSED');
    assert.ok(closeNeed2Res.body.data!.need.closedAt);

    // Fetch Institution History (simulating page reload from backend source of truth)
    type GroupShape = {
      requestId: string;
      title: string;
      category: string;
      status: string;
      classification: 'ACTIVE' | 'INACTIVE' | 'DIRECT';
      isActive: boolean;
      createdAt: string | null;
      closedAt: string | null;
      expiredAt: string | null;
      closeReason: string | null;
      events: Array<{ requestId: string | null; referenceId: string; eventType: string }>;
    };
    const segregatedHistRes = await requestJson<{
      activeRequestHistories: GroupShape[];
      inactiveRequestHistories: GroupShape[];
      directOfferHistory: GroupShape | null;
      requestHistories: GroupShape[];
    }>(baseUrl, '/api/institutions/history', { token: instToken });
    assert.equal(segregatedHistRes.status, 200);

    const activeIds = new Set(segregatedHistRes.body.data!.activeRequestHistories.map((g) => g.requestId));
    const inactiveIds = new Set(segregatedHistRes.body.data!.inactiveRequestHistories.map((g) => g.requestId));

    // Active section contains ACTIVE & PARTIALLY_FULFILLED only
    assert.equal(activeIds.has(freshActiveNeedId), true);
    assert.equal(activeIds.has(need1.id), true);
    assert.equal(activeIds.has(need2Id), false);
    assert.equal(activeIds.has(expiredNeedDoc._id.toString()), false);
    assert.equal(activeIds.has(fulfilledPastDoc._id.toString()), false);

    // Inactive section contains CLOSED, EXPIRED, and FULFILLED
    assert.equal(inactiveIds.has(need2Id), true);
    assert.equal(inactiveIds.has(expiredNeedDoc._id.toString()), true);
    assert.equal(inactiveIds.has(fulfilledPastDoc._id.toString()), true);

    const closedGroup = segregatedHistRes.body.data!.inactiveRequestHistories.find((g) => g.requestId === need2Id)!;
    assert.equal(closedGroup.status, 'CLOSED');
    assert.equal(closedGroup.classification, 'INACTIVE');
    assert.equal(closedGroup.isActive, false);
    assert.ok(closedGroup.closedAt);
    assert.equal(closedGroup.closeReason, 'Fulfilled locally by volunteers.');
    assert.equal(closedGroup.category, 'CLOTHING');
    // Existing contribution & delivery history remained intact on the manually closed request
    assert.ok(closedGroup.events.some((e) => e.referenceId === donation3Id && e.eventType === 'CONTRIBUTION_ACCEPTED'));
    assert.ok(closedGroup.events.some((e) => e.referenceId === donation3Id && e.eventType === 'CONTRIBUTION_DELIVERED'));
    assert.ok(closedGroup.events.some((e) => e.eventType === 'NEED_CLOSED'));

    const expiredGroup = segregatedHistRes.body.data!.inactiveRequestHistories.find(
      (g) => g.requestId === expiredNeedDoc._id.toString()
    )!;
    assert.equal(expiredGroup.status, 'EXPIRED');
    assert.equal(expiredGroup.classification, 'INACTIVE');
    assert.ok(expiredGroup.expiredAt);

    const fulfilledGroup = segregatedHistRes.body.data!.inactiveRequestHistories.find(
      (g) => g.requestId === fulfilledPastDoc._id.toString()
    )!;
    assert.equal(fulfilledGroup.status, 'FULFILLED');
    assert.equal(fulfilledGroup.classification, 'INACTIVE');

    // Direct offers remain isolated outside active & inactive request sections
    assert.ok(segregatedHistRes.body.data!.directOfferHistory);
    assert.equal(segregatedHistRes.body.data!.directOfferHistory!.classification, 'DIRECT');
    assert.ok(
      segregatedHistRes.body.data!.directOfferHistory!.events.some(
        (e) => e.referenceId === directDonationId
      )
    );
    assert.equal(
      closedGroup.events.some((e) => e.referenceId === directDonationId),
      false
    );

    // 10. Simplified 7-Stage Delivery Workflow & Separation of Contribution vs Pickup Statuses
    //     Specifically guards against the "Start Pickup -> returns to Accept Contribution" bug.
    const wfNeedRes = await requestJson<{
      need: { id: string; items: Array<{ id: string; quantityRequired: number }> };
    }>(baseUrl, '/api/institutions/needs', {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({
        title: `${RUN_TAG} Delivery Workflow Verification Need`,
        urgency: 'HIGH',
        requiredByDate: futureDate,
        description: 'End-to-end verification of separated contribution and pickup coordination states.',
        items: [
          {
            itemName: 'Wheat Flour',
            category: 'GROCERIES',
            quantityRequired: 30,
            unit: 'kg',
            description: 'Sealed bags',
          },
        ],
      }),
    });
    assert.equal(wfNeedRes.status, 201);
    const wfNeedId = wfNeedRes.body.data!.need.id;
    const wfItemId = wfNeedRes.body.data!.need.items[0].id;
    createdNeedIds.push(new Types.ObjectId(wfNeedId));

    // Step 1: CONTRIBUTION_SUBMITTED
    const wfCreate = await requestJson<{
      donation: { id: string; status: string };
    }>(baseUrl, '/api/donor/donations', {
      method: 'POST',
      token: donorAToken,
      body: JSON.stringify({
        donationKind: 'NEED_FULFILMENT',
        needId: wfNeedId,
        needItemId: wfItemId,
        quantity: 12,
        contributionType: 'INDIVIDUAL',
      }),
    });
    assert.equal(wfCreate.status, 201);
    const wfDonationId = wfCreate.body.data!.donation.id;
    createdDonationIds.push(new Types.ObjectId(wfDonationId));
    assert.equal(wfCreate.body.data!.donation.status, 'SUBMITTED');

    // Step 2: CONTRIBUTION_ACCEPTED once + duplicate accept guard
    const wfAccept = await requestJson<{
      contribution: { status: string; acceptedAt: string; pickupCoordination: { status: string } };
    }>(baseUrl, `/api/institutions/contributions/${wfDonationId}/accept`, {
      method: 'PATCH',
      token: instToken,
    });
    assert.equal(wfAccept.status, 200);
    assert.equal(wfAccept.body.data!.contribution.status, 'ACCEPTED');
    assert.ok(wfAccept.body.data!.contribution.acceptedAt);
    assert.equal(wfAccept.body.data!.contribution.pickupCoordination.status, 'NOT_SCHEDULED');

    const wfDupAccept = await requestJson(
      baseUrl,
      `/api/institutions/contributions/${wfDonationId}/accept`,
      { method: 'PATCH', token: instToken }
    );
    assert.equal(wfDupAccept.status, 409);

    // Step 3: Propose & Reject v1 -> Propose & Accept revised v2 (Contribution status stays ACCEPTED!)
    const wfProp1 = await requestJson<{
      coordination: { status: string; recordStatus: string; currentVersion: number };
    }>(baseUrl, `/api/pickup/donation/${wfDonationId}/propose`, {
      method: 'POST',
      token: donorAToken,
      body: JSON.stringify({
        method: 'DELIVER_BY_DONOR',
        scheduledDate: futureDate,
        scheduledTimeSlot: '09:00 AM – 11:00 AM IST',
        pickupLocation: 'North Campus Gate',
      }),
    });
    assert.equal(wfProp1.status, 200);
    assert.equal(wfProp1.body.data!.coordination.status, 'PROPOSED');
    assert.equal(wfProp1.body.data!.coordination.recordStatus, 'ACCEPTED');

    const wfReject1 = await requestJson<{
      coordination: { status: string; recordStatus: string };
    }>(baseUrl, `/api/pickup/donation/${wfDonationId}/respond`, {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({
        action: 'REJECT',
        proposalVersion: 1,
        rejectionReason: 'Evening slot fits our volunteers better.',
      }),
    });
    assert.equal(wfReject1.status, 200);
    assert.equal(wfReject1.body.data!.coordination.status, 'REJECTED');
    assert.equal(wfReject1.body.data!.coordination.recordStatus, 'ACCEPTED');

    const wfProp2 = await requestJson<{
      coordination: { currentVersion: number };
    }>(baseUrl, `/api/pickup/donation/${wfDonationId}/propose`, {
      method: 'POST',
      token: donorAToken,
      body: JSON.stringify({
        method: 'DELIVER_BY_DONOR',
        scheduledDate: futureDate,
        scheduledTimeSlot: '04:00 PM – 06:00 PM IST',
        pickupLocation: 'Main Reception Gate',
        instructions: 'Call security desk',
      }),
    });
    assert.equal(wfProp2.status, 200);
    assert.equal(wfProp2.body.data!.coordination.currentVersion, 2);

    // Step 4: PICKUP_CONFIRMED — identical confirmed details, contribution status NOT overwritten!
    const wfConfirm2 = await requestJson<{
      coordination: {
        status: string;
        recordStatus: string;
        confirmedDetails: { proposalVersion: number; scheduledTimeSlot: string; pickupLocation: string };
      };
    }>(baseUrl, `/api/pickup/donation/${wfDonationId}/respond`, {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({ action: 'ACCEPT', proposalVersion: 2 }),
    });
    assert.equal(wfConfirm2.status, 200);
    assert.equal(wfConfirm2.body.data!.coordination.status, 'CONFIRMED');
    assert.equal(wfConfirm2.body.data!.coordination.recordStatus, 'ACCEPTED');

    // Regression Check: Start Pickup (PICKUP_IN_PROGRESS) must NEVER revert status to SUBMITTED or IN_TRANSIT!
    const wfStartPickup = await requestJson<{
      coordination: { status: string; recordStatus: string };
    }>(baseUrl, `/api/pickup/donation/${wfDonationId}/stage`, {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({ stage: 'PICKUP_IN_PROGRESS' }),
    });
    assert.equal(wfStartPickup.status, 200);
    assert.equal(wfStartPickup.body.data!.coordination.recordStatus, 'ACCEPTED');

    // Step 5: PICKED_UP by Contributor -> Institution receives notification + status NEVER reverts
    const wfPickedUp = await requestJson<{
      coordination: { status: string; recordStatus: string };
    }>(baseUrl, `/api/pickup/donation/${wfDonationId}/stage`, {
      method: 'POST',
      token: donorAToken,
      body: JSON.stringify({ stage: 'PICKED_UP' }),
    });
    assert.equal(wfPickedUp.status, 200);
    assert.equal(wfPickedUp.body.data!.coordination.status, 'PICKED_UP');
    assert.equal(wfPickedUp.body.data!.coordination.recordStatus, 'ACCEPTED');

    // Simulate page refresh on BOTH dashboards -> consistent authoritative state, NEVER SUBMITTED!
    const [instRefresh1, donorRefresh1, instNotifsAfterPickup] = await Promise.all([
      requestJson<{
        contribution: {
          status: string;
          acceptedAt: string | null;
          pickupCoordination: {
            status: string;
            confirmedDetails: { proposalVersion: number; scheduledTimeSlot: string; pickupLocation: string } | null;
          };
        };
      }>(baseUrl, `/api/institutions/contributions/${wfDonationId}`, { token: instToken }),
      requestJson<{
        donation: {
          status: string;
          pickupCoordination: {
            status: string;
            confirmedDetails: { proposalVersion: number; scheduledTimeSlot: string; pickupLocation: string } | null;
          };
        };
      }>(baseUrl, `/api/donor/donations/${wfDonationId}`, { token: donorAToken }),
      requestJson<{ notifications: Array<{ eventKey?: string; relatedContributionId?: string; eventType: string }> }>(
        baseUrl,
        '/api/notifications',
        { token: instToken }
      ),
    ]);
    assert.equal(instRefresh1.body.data!.contribution.status, 'ACCEPTED');
    assert.equal(instRefresh1.body.data!.contribution.pickupCoordination.status, 'PICKED_UP');
    assert.equal(donorRefresh1.body.data!.donation.status, 'ACCEPTED');
    assert.equal(donorRefresh1.body.data!.donation.pickupCoordination.status, 'PICKED_UP');
    assert.deepEqual(
      instRefresh1.body.data!.contribution.pickupCoordination.confirmedDetails,
      donorRefresh1.body.data!.donation.pickupCoordination.confirmedDetails
    );
    assert.ok(
      instNotifsAfterPickup.body.data!.notifications.some(
        (n) => n.relatedContributionId === wfDonationId && n.eventType === 'PICKUP_UPDATED'
      )
    );

    // Step 6: DELIVERED by Contributor -> both dashboards see DELIVERED cleanly
    const wfDelivered = await requestJson<{
      coordination: { status: string; recordStatus: string };
    }>(baseUrl, `/api/pickup/donation/${wfDonationId}/stage`, {
      method: 'POST',
      token: donorAToken,
      body: JSON.stringify({ stage: 'DELIVERED' }),
    });
    assert.equal(wfDelivered.status, 200);
    assert.equal(wfDelivered.body.data!.coordination.status, 'DELIVERED');
    assert.equal(wfDelivered.body.data!.coordination.recordStatus, 'DELIVERED');

    // Legacy DB resilience: simulate an existing DB row that had status = 'IN_TRANSIT' -> MUST never return SUBMITTED!
    await Donation.updateOne({ _id: wfDonationId }, { $set: { status: 'IN_TRANSIT' } });
    const legacyInstRead = await requestJson<{
      contribution: { status: string };
    }>(baseUrl, `/api/institutions/contributions/${wfDonationId}`, { token: instToken });
    assert.notEqual(legacyInstRead.body.data!.contribution.status, 'SUBMITTED');
    assert.equal(legacyInstRead.body.data!.contribution.status, 'PICKUP_ARRANGED');
    const legacyDupAccept = await requestJson(
      baseUrl,
      `/api/institutions/contributions/${wfDonationId}/accept`,
      { method: 'PATCH', token: instToken }
    );
    assert.equal(legacyDupAccept.status, 409);

    // Step 7: RECEIPT_CONFIRMED by Institution -> settles item quantities & sets coordination COMPLETED
    const wfReceipt = await requestJson<{
      contribution: { status: string; receivedQuantity: number; pickupCoordination: { status: string } };
      linkedNeed: { reservedQuantity: number; fulfilledQuantity: number; remainingQuantity: number };
    }>(baseUrl, `/api/institutions/contributions/${wfDonationId}/confirm-receipt`, {
      method: 'PATCH',
      token: instToken,
      body: JSON.stringify({ receivedQuantity: 10, receiptNotes: '10 kg intact' }),
    });
    assert.equal(wfReceipt.status, 200);
    assert.equal(wfReceipt.body.data!.contribution.status, 'RECEIPT_CONFIRMED');
    assert.equal(wfReceipt.body.data!.contribution.receivedQuantity, 10);
    assert.equal(wfReceipt.body.data!.contribution.pickupCoordination.status, 'COMPLETED');
    assert.equal(wfReceipt.body.data!.linkedNeed.reservedQuantity, 0);
    assert.equal(wfReceipt.body.data!.linkedNeed.fulfilledQuantity, 10);
    assert.equal(wfReceipt.body.data!.linkedNeed.remainingQuantity, 20);

    // -----------------------------------------------------------------------
    // 8. Handover Cancellation Guards, Schedule Persistence & Multi-Donor Isolation
    // -----------------------------------------------------------------------
    const multiNeedRes = await requestJson<{
      need: { id: string; items: Array<{ id: string }> };
    }>(
      baseUrl,
      '/api/institutions/needs',
      {
        method: 'POST',
        token: instToken,
        body: JSON.stringify({
          title: `${RUN_TAG} Multi-Donor Handover Need`,
          urgency: 'HIGH',
          requiredByDate: futureDate,
          requiredByTime: '20:30',
          description: 'Need for cancellation & schedule persistence tests',
          items: [{ itemName: 'Rice', category: 'FOOD', quantityRequired: 20, unit: 'kg' }],
        }),
      }
    );
    assert.equal(multiNeedRes.status, 201);
    const multiNeedId = multiNeedRes.body.data!.need.id;
    const multiNeedItemId = multiNeedRes.body.data!.need.items[0].id;
    createdNeedIds.push(new Types.ObjectId(multiNeedId));

    // 8a. Cancellation BEFORE handover succeeds & PENDING proposal stays "Not scheduled yet"
    const preCancelContribRes = await requestJson<{ donation: { id: string } }>(
      baseUrl,
      '/api/donor/donations',
      {
        method: 'POST',
        token: donorAToken,
        body: JSON.stringify({
          needId: multiNeedId,
          needItemId: multiNeedItemId,
          quantity: 5,
          contributionType: 'INDIVIDUAL',
        }),
      }
    );
    assert.equal(preCancelContribRes.status, 201);
    const preCancelId = preCancelContribRes.body.data!.donation.id;
    assert.equal(
      (
        await requestJson(
          baseUrl,
          `/api/institutions/contributions/${preCancelId}/accept`,
          { method: 'PATCH', token: instToken }
        )
      ).status,
      200
    );
    assert.equal(
      (
        await requestJson(baseUrl, `/api/pickup/donation/${preCancelId}/propose`, {
          method: 'POST',
          token: donorAToken,
          body: JSON.stringify({
            method: 'DELIVER_BY_DONOR',
            scheduledDate: futureDate,
            scheduledTimeSlot: '09:00 AM – 11:00 AM IST',
            pickupLocation: 'Gate 1',
          }),
        })
      ).status,
      200
    );
    const pendingScheduleDonor = await requestJson<{
      donation: {
        scheduledDateLabel: string;
        scheduledTimeSlot?: string;
        pickupCoordination: { status: string; confirmedDetails: unknown };
      };
    }>(baseUrl, `/api/donor/donations/${preCancelId}`, { token: donorAToken });
    assert.equal(pendingScheduleDonor.body.data!.donation.pickupCoordination.status, 'PROPOSED');
    assert.equal(pendingScheduleDonor.body.data!.donation.pickupCoordination.confirmedDetails, null);
    assert.equal(pendingScheduleDonor.body.data!.donation.scheduledDateLabel, 'Not scheduled yet');
    assert.equal(pendingScheduleDonor.body.data!.donation.scheduledTimeSlot, undefined);

    const cancelBeforeHandover = await requestJson<{ contribution: { status: string } }>(
      baseUrl,
      `/api/institutions/contributions/${preCancelId}/cancel`,
      { method: 'PATCH', token: instToken }
    );
    assert.equal(cancelBeforeHandover.status, 200);
    assert.equal(cancelBeforeHandover.body.data!.contribution.status, 'CANCELLED');

    // 8b. Multi-donor independent schedules & cancellation blocks after handover starts
    const [donorASelfRes, donorBPickupRes] = await Promise.all([
      requestJson<{ donation: { id: string } }>(baseUrl, '/api/donor/donations', {
        method: 'POST',
        token: donorAToken,
        headers: { 'Idempotency-Key': `${RUN_TAG}-self-a` },
        body: JSON.stringify({
          needId: multiNeedId,
          needItemId: multiNeedItemId,
          quantity: 5,
          contributionType: 'INDIVIDUAL',
        }),
      }),
      requestJson<{ donation: { id: string } }>(baseUrl, '/api/donor/donations', {
        method: 'POST',
        token: donorBToken,
        headers: { 'Idempotency-Key': `${RUN_TAG}-pickup-b` },
        body: JSON.stringify({
          needId: multiNeedId,
          needItemId: multiNeedItemId,
          quantity: 5,
          contributionType: 'INDIVIDUAL',
        }),
      }),
    ]);
    assert.equal(donorASelfRes.status, 201);
    assert.equal(donorBPickupRes.status, 201);
    const donorASelfId = donorASelfRes.body.data!.donation.id;
    const donorBPickupId = donorBPickupRes.body.data!.donation.id;

    const [acceptARes, acceptBRes] = await Promise.all([
      requestJson(baseUrl, `/api/institutions/contributions/${donorASelfId}/accept`, {
        method: 'PATCH',
        token: instToken,
      }),
      requestJson(baseUrl, `/api/institutions/contributions/${donorBPickupId}/accept`, {
        method: 'PATCH',
        token: instToken,
      }),
    ]);
    assert.equal(acceptARes.status, 200);
    assert.equal(acceptBRes.status, 200);

    const dateA = futureDate;
    const dateB = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString().slice(0, 10);

    // Propose & confirm independent schedules
    await requestJson(baseUrl, `/api/pickup/donation/${donorASelfId}/propose`, {
      method: 'POST',
      token: donorAToken,
      body: JSON.stringify({
        method: 'DELIVER_BY_DONOR',
        scheduledDate: dateA,
        scheduledTimeSlot: '09:00 AM – 11:00 AM IST',
        pickupLocation: 'Main Gate',
      }),
    });
    await requestJson(baseUrl, `/api/pickup/donation/${donorASelfId}/respond`, {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({ action: 'ACCEPT', proposalVersion: 1 }),
    });

    await requestJson(baseUrl, `/api/pickup/donation/${donorBPickupId}/propose`, {
      method: 'POST',
      token: instToken,
      body: JSON.stringify({
        method: 'INSTITUTION_PICKUP',
        scheduledDate: dateB,
        scheduledTimeSlot: '02:00 PM – 04:00 PM IST',
        pickupLocation: 'Donor B Residence',
      }),
    });
    await requestJson(baseUrl, `/api/pickup/donation/${donorBPickupId}/respond`, {
      method: 'POST',
      token: donorBToken,
      body: JSON.stringify({ action: 'ACCEPT', proposalVersion: 1 }),
    });

    // Self-Delivery: Donor A clicks "On the Way" -> Institution cancellation MUST be blocked (409)
    const onTheWayRes = await requestJson<{ coordination: { status: string } }>(
      baseUrl,
      `/api/pickup/donation/${donorASelfId}/stage`,
      {
        method: 'POST',
        token: donorAToken,
        body: JSON.stringify({ stage: 'OUT_FOR_DELIVERY', travelConfirmed: true }),
      }
    );
    assert.equal(onTheWayRes.status, 200);
    assert.equal(onTheWayRes.body.data!.coordination.status, 'OUT_FOR_DELIVERY');

    const cancelAfterOnTheWay = await requestJson(
      baseUrl,
      `/api/institutions/contributions/${donorASelfId}/cancel`,
      { method: 'PATCH', token: instToken }
    );
    assert.equal(cancelAfterOnTheWay.status, 409);

    // Donor B is still CONFIRMED and unaffected by Donor A's handover; Institution initiates pickup -> cancellation MUST be blocked (409)
    const initPickupRes = await requestJson<{ coordination: { status: string } }>(
      baseUrl,
      `/api/pickup/donation/${donorBPickupId}/stage`,
      {
        method: 'POST',
        token: instToken,
        body: JSON.stringify({ stage: 'PICKUP_INITIATED', travelConfirmed: true }),
      }
    );
    assert.equal(initPickupRes.status, 200);
    assert.equal(initPickupRes.body.data!.coordination.status, 'PICKUP_INITIATED');

    const cancelAfterInitPickup = await requestJson(
      baseUrl,
      `/api/institutions/contributions/${donorBPickupId}/cancel`,
      { method: 'PATCH', token: instToken }
    );
    assert.equal(cancelAfterInitPickup.status, 409);

    // Complete Donor B's pickup & receipt -> schedule MUST be retained throughout
    assert.equal(
      (
        await requestJson(baseUrl, `/api/pickup/donation/${donorBPickupId}/stage`, {
          method: 'POST',
          token: donorBToken,
          body: JSON.stringify({ stage: 'PICKED_UP' }),
        })
      ).status,
      200
    );
    assert.equal(
      (
        await requestJson(baseUrl, `/api/pickup/donation/${donorBPickupId}/stage`, {
          method: 'POST',
          token: instToken,
          body: JSON.stringify({ stage: 'COMPLETED' }),
        })
      ).status,
      200
    );

    const [donorARead, donorBRead, instReadB] = await Promise.all([
      requestJson<{
        donation: {
          scheduledDateLabel: string;
          scheduledTimeSlot?: string;
          pickupCoordination: {
            status: string;
            confirmedDetails: { scheduledDate: string; scheduledTimeSlot: string } | null;
          };
        };
      }>(baseUrl, `/api/donor/donations/${donorASelfId}`, { token: donorAToken }),
      requestJson<{
        donation: {
          status: string;
          scheduledDateLabel: string;
          scheduledTimeSlot?: string;
          pickupCoordination: {
            status: string;
            confirmedDetails: { scheduledDate: string; scheduledTimeSlot: string } | null;
          };
        };
      }>(baseUrl, `/api/donor/donations/${donorBPickupId}`, { token: donorBToken }),
      requestJson<{
        contribution: {
          status: string;
          pickupCoordination: {
            status: string;
            confirmedDetails: { scheduledDate: string; scheduledTimeSlot: string } | null;
          };
        };
      }>(baseUrl, `/api/institutions/contributions/${donorBPickupId}`, { token: instToken }),
    ]);

    assert.equal(donorARead.body.data!.donation.pickupCoordination.status, 'OUT_FOR_DELIVERY');
    assert.equal(donorARead.body.data!.donation.scheduledDateLabel, dateA);
    assert.equal(donorARead.body.data!.donation.scheduledTimeSlot, '09:00 AM – 11:00 AM IST');

    assert.equal(donorBRead.body.data!.donation.status, 'RECEIPT_CONFIRMED');
    assert.equal(donorBRead.body.data!.donation.pickupCoordination.status, 'COMPLETED');
    assert.equal(donorBRead.body.data!.donation.scheduledDateLabel, dateB);
    assert.equal(donorBRead.body.data!.donation.scheduledTimeSlot, '02:00 PM – 04:00 PM IST');
    assert.equal(instReadB.body.data!.contribution.pickupCoordination.confirmedDetails?.scheduledDate, dateB);
    assert.equal(
      instReadB.body.data!.contribution.pickupCoordination.confirmedDetails?.scheduledTimeSlot,
      '02:00 PM – 04:00 PM IST'
    );

    // -----------------------------------------------------------------------
    // 9. Mutual Delivery Verification (OTP + Acknowledgements) & Digital PDF Receipt
    // -----------------------------------------------------------------------
    const capturedOtps: Array<{ to: string; subject: string; otp: string }> = [];
    const otpEmailMock = mock.method(emailDeliveryStore, 'sendEmail', async (payload) => {
      const match = payload.text.match(/is:\s*(\d{6})/);
      if (match?.[1]) {
        capturedOtps.push({ to: payload.to, subject: payload.subject, otp: match[1] });
      }
      return { delivered: true, provider: 'dev-log' as const };
    });

    try {
      const otpNeedRes = await requestJson<{
        need: { id: string; items: Array<{ id: string }> };
      }>(baseUrl, '/api/institutions/needs', {
        method: 'POST',
        token: instToken,
        body: JSON.stringify({
          title: `${RUN_TAG} OTP Verification & Receipt Need`,
          urgency: 'HIGH',
          requiredByDate: futureDate,
          requiredByTime: '20:30',
          description: 'Testing Workflow A & Workflow B OTP verification and PDF receipts',
          items: [{ itemName: 'Dal', category: 'FOOD', quantityRequired: 20, unit: 'kg' }],
        }),
      });
      assert.equal(otpNeedRes.status, 201);
      const otpNeedId = otpNeedRes.body.data!.need.id;
      const otpNeedItemId = otpNeedRes.body.data!.need.items[0].id;
      createdNeedIds.push(new Types.ObjectId(otpNeedId));

      const [wfADonRes, wfBDonRes] = await Promise.all([
        requestJson<{ donation: { id: string; preferredDeliveryMethod?: string; method?: string } }>(baseUrl, '/api/donor/donations', {
          method: 'POST',
          token: donorAToken,
          body: JSON.stringify({
            needId: otpNeedId,
            needItemId: otpNeedItemId,
            quantity: 6,
            preferredDeliveryMethod: 'DELIVER_BY_DONOR',
            contributionType: 'INDIVIDUAL',
          }),
        }),
        requestJson<{ donation: { id: string; preferredDeliveryMethod?: string; method?: string } }>(baseUrl, '/api/donor/donations', {
          method: 'POST',
          token: donorBToken,
          body: JSON.stringify({
            needId: otpNeedId,
            needItemId: otpNeedItemId,
            quantity: 4,
            preferredDeliveryMethod: 'PICKUP_BY_INSTITUTION',
            contributionType: 'INDIVIDUAL',
          }),
        }),
      ]);
      assert.equal(wfADonRes.body.data!.donation.preferredDeliveryMethod, 'DELIVER_BY_DONOR');
      assert.equal(wfADonRes.body.data!.donation.method, 'DELIVER_BY_DONOR');
      assert.equal(wfBDonRes.body.data!.donation.preferredDeliveryMethod, 'PICKUP_BY_INSTITUTION');
      assert.equal(wfBDonRes.body.data!.donation.method, 'PICKUP_BY_INSTITUTION');
      const wfAId = wfADonRes.body.data!.donation.id;
      const wfBId = wfBDonRes.body.data!.donation.id;

      await Promise.all([
        requestJson(baseUrl, `/api/institutions/contributions/${wfAId}/accept`, {
          method: 'PATCH',
          token: instToken,
        }),
        requestJson(baseUrl, `/api/institutions/contributions/${wfBId}/accept`, {
          method: 'PATCH',
          token: instToken,
        }),
      ]);

      // Confirm schedules for Workflow A (Self Delivery) and Workflow B (Institution Pickup)
      await requestJson(baseUrl, `/api/pickup/donation/${wfAId}/propose`, {
        method: 'POST',
        token: donorAToken,
        body: JSON.stringify({
          method: 'DELIVER_BY_DONOR',
          scheduledDate: futureDate,
          scheduledTimeSlot: '09:00 AM – 11:00 AM IST',
          pickupLocation: 'Institution Gate',
        }),
      });
      await requestJson(baseUrl, `/api/pickup/donation/${wfAId}/respond`, {
        method: 'POST',
        token: instToken,
        body: JSON.stringify({ action: 'ACCEPT', proposalVersion: 1 }),
      });

      await requestJson(baseUrl, `/api/pickup/donation/${wfBId}/propose`, {
        method: 'POST',
        token: instToken,
        body: JSON.stringify({
          method: 'INSTITUTION_PICKUP',
          scheduledDate: futureDate,
          scheduledTimeSlot: '02:00 PM – 04:00 PM IST',
          pickupLocation: 'Donor B Home',
        }),
      });
      await requestJson(baseUrl, `/api/pickup/donation/${wfBId}/respond`, {
        method: 'POST',
        token: donorBToken,
        body: JSON.stringify({ action: 'ACCEPT', proposalVersion: 1 }),
      });

      // Workflow A Step 1: Donor delivery checkbox is mandatory
      const wfAMissingCheckbox = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfAId}/stage`,
        {
          method: 'POST',
          token: donorAToken,
          body: JSON.stringify({ stage: 'OUT_FOR_DELIVERY', travelConfirmed: false }),
        }
      );
      assert.equal(wfAMissingCheckbox.status, 400);

      const wfAOnWay = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfAId}/stage`,
        {
          method: 'POST',
          token: donorAToken,
          body: JSON.stringify({ stage: 'OUT_FOR_DELIVERY', travelConfirmed: true }),
        }
      );
      assert.equal(wfAOnWay.status, 200);

      // Unauthorized user cannot request OTP (403)
      const wfAUnauthOtpReq = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfAId}/otp/request`,
        { method: 'POST', token: outsiderToken }
      );
      assert.equal(wfAUnauthOtpReq.status, 403);

      // Workflow A Step 2: Institution requests Delivery OTP -> emailed to Donor A, not exposed in response
      const wfAReqOtp = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfAId}/otp/request`,
        { method: 'POST', token: instToken }
      );
      assert.equal(wfAReqOtp.status, 200);
      assert.equal(capturedOtps.length, 1);
      const otpA = capturedOtps[0].otp;
      assert.ok(!JSON.stringify(wfAReqOtp.body).includes(otpA));

      // Resend cooldown enforced (429)
      const wfAResendTooSoon = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfAId}/otp/request`,
        { method: 'POST', token: instToken }
      );
      assert.equal(wfAResendTooSoon.status, 429);

      // Missing acknowledgement checkbox rejected (400)
      const wfANoAck = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfAId}/otp/verify`,
        {
          method: 'POST',
          token: instToken,
          body: JSON.stringify({ otp: otpA, acknowledgementConfirmed: false }),
        }
      );
      assert.equal(wfANoAck.status, 400);

      // Wrong OTP rejected (400)
      const wfAWrongOtp = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfAId}/otp/verify`,
        {
          method: 'POST',
          token: instToken,
          body: JSON.stringify({
            otp: otpA === '000000' ? '999999' : '000000',
            acknowledgementConfirmed: true,
          }),
        }
      );
      assert.equal(wfAWrongOtp.status, 400);

      // Valid OTP + acknowledgement completes Workflow A & generates PDF receipt
      const wfAVerify = await requestJson<{
        coordination: {
          status: string;
          recordStatus: string;
          digitalReceipt: { receiptNumber: string; available: boolean } | null;
        };
      }>(baseUrl, `/api/pickup/donation/${wfAId}/otp/verify`, {
        method: 'POST',
        token: instToken,
        body: JSON.stringify({ otp: otpA, acknowledgementConfirmed: true }),
      });
      assert.equal(wfAVerify.status, 200);
      assert.equal(wfAVerify.body.data!.coordination.status, 'COMPLETED');
      assert.equal(wfAVerify.body.data!.coordination.recordStatus, 'RECEIPT_CONFIRMED');
      assert.equal(wfAVerify.body.data!.coordination.digitalReceipt?.available, true);
      const receiptNumA = wfAVerify.body.data!.coordination.digitalReceipt!.receiptNumber;

      // Single-use: OTP cannot be reused
      const wfAReuse = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfAId}/otp/verify`,
        {
          method: 'POST',
          token: instToken,
          body: JSON.stringify({ otp: otpA, acknowledgementConfirmed: true }),
        }
      );
      assert.equal(wfAReuse.status, 409);

      // Both Donor A and Institution can download the PDF receipt; outsider gets 403
      const [donorAReceiptRes, instAReceiptRes, outsiderReceiptRes] = await Promise.all([
        fetch(`${baseUrl}/api/pickup/donation/${wfAId}/receipt`, {
          headers: { Authorization: `Bearer ${donorAToken}` },
        }),
        fetch(`${baseUrl}/api/pickup/donation/${wfAId}/receipt`, {
          headers: { Authorization: `Bearer ${instToken}` },
        }),
        fetch(`${baseUrl}/api/pickup/donation/${wfAId}/receipt`, {
          headers: { Authorization: `Bearer ${outsiderToken}` },
        }),
      ]);
      assert.equal(donorAReceiptRes.status, 200);
      assert.equal(instAReceiptRes.status, 200);
      assert.equal(outsiderReceiptRes.status, 403);
      assert.equal(donorAReceiptRes.headers.get('content-type'), 'application/pdf');
      const pdfBytesA = Buffer.from(await donorAReceiptRes.arrayBuffer());
      assert.equal(pdfBytesA.subarray(0, 5).toString('ascii'), '%PDF-');
      assert.ok(!pdfBytesA.toString('latin1').includes(otpA));

      // Repeated receipt requests do not change receiptNumber or create duplicates
      const repeatCheck = await requestJson<{
        donation: { pickupCoordination: { digitalReceipt: { receiptNumber: string } } };
      }>(baseUrl, `/api/donor/donations/${wfAId}`, { token: donorAToken });
      assert.equal(
        repeatCheck.body.data!.donation.pickupCoordination.digitalReceipt.receiptNumber,
        receiptNumA
      );

      // Workflow B Step 1: Institution pickup checkbox is mandatory
      const wfBMissingCheckbox = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfBId}/stage`,
        {
          method: 'POST',
          token: instToken,
          body: JSON.stringify({ stage: 'PICKUP_INITIATED', travelConfirmed: false }),
        }
      );
      assert.equal(wfBMissingCheckbox.status, 400);

      const wfBOnWay = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfBId}/stage`,
        {
          method: 'POST',
          token: instToken,
          body: JSON.stringify({ stage: 'PICKUP_INITIATED', travelConfirmed: true }),
        }
      );
      assert.equal(wfBOnWay.status, 200);

      // Workflow B Step 2: Donor B requests Pickup OTP -> emailed to Institution
      const wfBReqOtp = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfBId}/otp/request`,
        { method: 'POST', token: donorBToken }
      );
      assert.equal(wfBReqOtp.status, 200);
      assert.equal(capturedOtps.length, 2);
      const otpB = capturedOtps[1].otp;
      assert.ok(!JSON.stringify(wfBReqOtp.body).includes(otpB));

      // Brute-force protection: 5 wrong attempts lock out OTP (429)
      for (let attempt = 1; attempt <= 5; attempt++) {
        const badRes = await requestJson(
          baseUrl,
          `/api/pickup/donation/${wfBId}/otp/verify`,
          {
            method: 'POST',
            token: donorBToken,
            body: JSON.stringify({
              otp: otpB === '111111' ? '222222' : '111111',
              acknowledgementConfirmed: true,
            }),
          }
        );
        assert.equal(badRes.status, attempt === 5 ? 429 : 400);
      }

      // Expired OTP rejected after TTL
      await Donation.updateOne(
        { _id: wfBId },
        {
          $set: {
            'pickupCoordination.deliveryVerification.otpResendAvailableAt': new Date(
              Date.now() - 1000
            ),
          },
        }
      );
      const wfBRegenOtp = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfBId}/otp/request`,
        { method: 'POST', token: donorBToken }
      );
      assert.equal(wfBRegenOtp.status, 200);
      const otpB2 = capturedOtps[2].otp;
      await Donation.updateOne(
        { _id: wfBId },
        {
          $set: {
            'pickupCoordination.deliveryVerification.otpExpiresAt': new Date(
              Date.now() - 1000
            ),
            'pickupCoordination.deliveryVerification.otpResendAvailableAt': new Date(
              Date.now() - 1000
            ),
          },
        }
      );
      const wfBExpiredRes = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfBId}/otp/verify`,
        {
          method: 'POST',
          token: donorBToken,
          body: JSON.stringify({ otp: otpB2, acknowledgementConfirmed: true }),
        }
      );
      assert.equal(wfBExpiredRes.status, 400);

      // Fresh OTP + Donor B acknowledgement completes Workflow B & settles Need quantities
      const wfBFinalOtpReq = await requestJson(
        baseUrl,
        `/api/pickup/donation/${wfBId}/otp/request`,
        { method: 'POST', token: donorBToken }
      );
      assert.equal(wfBFinalOtpReq.status, 200);
      const otpB3 = capturedOtps[3].otp;

      const wfBVerify = await requestJson<{
        coordination: {
          status: string;
          recordStatus: string;
          digitalReceipt: { receiptNumber: string; available: boolean } | null;
        };
      }>(baseUrl, `/api/pickup/donation/${wfBId}/otp/verify`, {
        method: 'POST',
        token: donorBToken,
        body: JSON.stringify({ otp: otpB3, acknowledgementConfirmed: true }),
      });
      assert.equal(wfBVerify.status, 200);
      assert.equal(wfBVerify.body.data!.coordination.status, 'COMPLETED');
      assert.equal(wfBVerify.body.data!.coordination.recordStatus, 'RECEIPT_CONFIRMED');
      assert.equal(wfBVerify.body.data!.coordination.digitalReceipt?.available, true);

      const needAfterBoth = await requestJson<{
        need: { fulfilledQuantity: number; reservedQuantity: number };
      }>(baseUrl, `/api/institutions/needs/${otpNeedId}`, { token: instToken });
      assert.equal(needAfterBoth.body.data!.need.fulfilledQuantity, 10);
      assert.equal(needAfterBoth.body.data!.need.reservedQuantity, 0);
    } finally {
      otpEmailMock.mock.restore();
    }
  });

  test('Real DB Email Verification (phone-free signup, OTP verify, reuse block, login gate) & Support Ticket workflow', async (t) => {
    if (!dbConnected) {
      t.skip('MONGODB_URI not configured for isolated DB test');
      return;
    }

    const capturedTexts: string[] = [];
    const sendMock = mock.method(emailDeliveryStore, 'sendEmail', async (payload) => {
      capturedTexts.push(payload.text);
      return { delivered: true, provider: 'dev-log' as const };
    });

    try {
      const testEmail = `${RUN_TAG}-verify-flow@example.com`;
      const regRes = await requestJson<{
        user: { id: string; emailVerified?: boolean; role: UserRole };
        requiresEmailVerification?: boolean;
      }>(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: `${RUN_TAG} Verify Donor`,
          email: testEmail,
          password: 'VerifyPassword123!',
          role: 'DONOR',
        }),
      });
      assert.equal(regRes.status, 201);
      assert.equal(regRes.body.data!.requiresEmailVerification, true);
      assert.equal(regRes.body.data!.user.emailVerified, false);

      const newUserId = new Types.ObjectId(regRes.body.data!.user.id);
      createdUserIds.push(newUserId);

      // Login must be blocked until email is verified
      const blockedLogin = await requestJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: testEmail,
          password: 'VerifyPassword123!',
        }),
      });
      assert.equal(blockedLogin.status, 403);
      assert.equal(blockedLogin.body.code, 'EMAIL_NOT_VERIFIED');

      // Extract OTP sent to email provider
      const lastEmail = capturedTexts[capturedTexts.length - 1] ?? '';
      const otpMatch = lastEmail.match(/\b(\d{6})\b/);
      assert.ok(otpMatch, 'Expected 6-digit OTP in verification email body');
      const otp = otpMatch[1];

      // Immediate resend hits cooldown 429
      const cooldownRes = await requestJson(baseUrl, '/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email: testEmail }),
      });
      assert.equal(cooldownRes.status, 429);

      // Wrong OTP fails with 400
      const wrongOtp = otp === '000000' ? '111111' : '000000';
      const wrongRes = await requestJson(baseUrl, '/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email: testEmail, otp: wrongOtp }),
      });
      assert.equal(wrongRes.status, 400);

      // Valid OTP verifies account & issues session JWT
      const verifyRes = await requestJson<{
        user: { id: string; emailVerified: boolean };
        token?: string;
      }>(baseUrl, '/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email: testEmail, otp }),
      });
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.body.data!.user.emailVerified, true);
      assert.equal(verifyRes.body.data!.token, undefined);

      // Token/OTP cannot be reused
      const reuseRes = await requestJson(baseUrl, '/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email: testEmail, otp }),
      });
      assert.equal(reuseRes.status, 400);

      // Login succeeds once verified
      const loginOk = await requestJson<{ token: string }>(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: testEmail,
          password: 'VerifyPassword123!',
        }),
      });
      assert.equal(loginOk.status, 200);

      // Support ticket creation, retrieval, and Admin triage workflow
      const donorJwt = loginOk.body.data!.token;
      const createTicketRes = await requestJson<{
        ticket: { id: string; status: string; subject: string };
      }>(baseUrl, '/api/support/tickets', {
        method: 'POST',
        token: donorJwt,
        body: JSON.stringify({
          category: 'Contribution & Pickup',
          subject: `${RUN_TAG} Pickup slot inquiry`,
          message: 'Need confirmation on drop-off timing at Koramangala gate.',
        }),
      });
      assert.equal(createTicketRes.status, 201);
      const ticketId = createTicketRes.body.data!.ticket.id;
      assert.equal(createTicketRes.body.data!.ticket.status, 'OPEN');

      const myTicketsRes = await requestJson<{
        tickets: Array<{ id: string; status: string }>;
      }>(baseUrl, '/api/support/tickets/my', { token: donorJwt });
      assert.equal(myTicketsRes.status, 200);
      assert.ok(myTicketsRes.body.data!.tickets.some((tk) => tk.id === ticketId));

      // Non-admin cannot access admin ticket queue
      const forbiddenQueue = await requestJson(baseUrl, '/api/support/admin/tickets', {
        token: donorJwt,
      });
      assert.equal(forbiddenQueue.status, 403);

      // Admin resolves ticket
      const adminUser = await User.create({
        name: `${RUN_TAG} Admin`,
        email: `${RUN_TAG}-admin@example.com`,
        passwordHash: 'hash',
        role: 'ADMIN',
        isActive: true,
        emailVerified: true,
      });
      createdUserIds.push(adminUser._id);
      const adminToken = signToken(adminUser._id.toString(), 'ADMIN');

      const patchTicketRes = await requestJson<{
        ticket: { id: string; status: string; adminNotes?: string | null };
      }>(baseUrl, `/api/support/admin/tickets/${ticketId}`, {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({
          status: 'RESOLVED',
          adminNotes: 'Confirmed gate entry hours with Institution.',
        }),
      });
      assert.equal(patchTicketRes.status, 200);
      assert.equal(patchTicketRes.body.data!.ticket.status, 'RESOLVED');
      assert.equal(
        patchTicketRes.body.data!.ticket.adminNotes,
        'Confirmed gate entry hours with Institution.'
      );
    } finally {
      sendMock.mock.restore();
    }
  });
});
