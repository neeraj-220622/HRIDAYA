import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, afterEach, before, describe, mock } from 'node:test';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { NeedModel } from '../../src/features/institution/i-need.model';
import {
  evaluateFoodOfferEligibility,
  scoreEligibleOfferForNeed,
} from '../../src/features/restaurant/r-food-eligibility.service';
import { FoodOffer } from '../../src/features/restaurant/r-food-offer.model';
import { Institution } from '../../src/models/institution.model';
import { Restaurant } from '../../src/models/restaurant.model';
import { User, UserRole } from '../../src/models/user.model';
import { Notification } from '../../src/features/notifications/notification.model';
import { cancelFoodOfferByInstitution, cancelRestaurantFoodOffer } from '../../src/features/restaurant/r-food-offer.service';

dotenv.config();

process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/hridaya_test';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-minimum-32-characters-long';
process.env.JWT_EXPIRES_IN ||= '1d';

let server: http.Server;
let baseUrl: string;
let jwtSecret: string;

function makeToken(userId: Types.ObjectId, role: UserRole): string {
  return jwt.sign({ role }, jwtSecret, {
    subject: userId.toString(),
    expiresIn: '1d',
  });
}

function mockAuthUser(userId: Types.ObjectId, role: UserRole, name = 'Test Actor') {
  mock.method(User, 'findById', () => {
    const rec = { _id: userId, id: userId.toString(), name, role, isActive: true };
    return Object.assign(Promise.resolve(rec), { select: async () => rec });
  });
}

async function reqJson<T = unknown>(
  urlPath: string,
  options: RequestInit = {}
): Promise<{ status: number; body: { success: boolean; message?: string; code?: string; data?: T } }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const body = (await res.json()) as {
    success: boolean;
    message?: string;
    code?: string;
    data?: T;
  };
  return { status: res.status, body };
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

describe('Food Eligibility Rule-Based Service', () => {
  test('marks complete safe offer ELIGIBLE', () => {
    const now = new Date('2026-12-10T10:00:00.000Z');
    const result = evaluateFoodOfferEligibility({
      foodCategory: 'COOKED_MEALS',
      quantity: 30,
      preparedAt: new Date('2026-12-10T09:30:00.000Z'),
      availableUntil: new Date('2026-12-10T14:00:00.000Z'),
      storageType: 'HOT_HELD',
      storageTemperatureCelsius: 65,
      sealedPackaging: true,
      markedUnsafe: false,
      pickupAddress: '12th Main Indiranagar, Bengaluru 560038',
      now,
    });
    assert.equal(result.eligibilityStatus, 'ELIGIBLE');
    assert.equal(result.ineligibilityReasons.length, 0);
  });

  test('rejects expired food, thermal missing temp, missing cooked preparedAt, and unsafe flags', () => {
    const now = new Date('2026-12-10T10:00:00.000Z');

    const expired = evaluateFoodOfferEligibility({
      foodCategory: 'PACKED_FOOD',
      quantity: 15,
      availableUntil: new Date('2026-12-10T09:00:00.000Z'),
      storageType: 'AMBIENT_SEALED',
      sealedPackaging: true,
      markedUnsafe: false,
      pickupAddress: '12th Main Indiranagar, Bengaluru 560038',
      now,
    });
    assert.equal(expired.eligibilityStatus, 'INELIGIBLE');
    assert.ok(expired.ineligibilityReasons.some((r) => r.toLowerCase().includes('expired')));

    const missingPrepDraft = evaluateFoodOfferEligibility({
      foodCategory: 'COOKED_MEALS',
      quantity: 20,
      preparedAt: null,
      availableUntil: new Date('2026-12-10T14:00:00.000Z'),
      storageType: 'HOT_HELD',
      storageTemperatureCelsius: null,
      sealedPackaging: true,
      markedUnsafe: false,
      pickupAddress: '12th Main Indiranagar, Bengaluru 560038',
      draftPendingMode: true,
      now,
    });
    assert.equal(missingPrepDraft.eligibilityStatus, 'PENDING_CHECK');

    const unsafe = evaluateFoodOfferEligibility({
      foodCategory: 'PACKED_FOOD',
      quantity: 10,
      availableUntil: new Date('2026-12-10T14:00:00.000Z'),
      storageType: 'REFRIGERATED',
      storageTemperatureCelsius: 4,
      sealedPackaging: true,
      markedUnsafe: true,
      pickupAddress: '12th Main Indiranagar, Bengaluru 560038',
      now,
    });
    assert.equal(unsafe.eligibilityStatus, 'INELIGIBLE');
    assert.ok(unsafe.ineligibilityReasons.some((r) => r.toLowerCase().includes('unsafe')));
  });

  test('refuses matching for INELIGIBLE offer and computes explainable weighted score for ELIGIBLE offer', () => {
    assert.throws(() =>
      scoreEligibleOfferForNeed({
        eligibilityStatus: 'INELIGIBLE',
        offerQuantity: 20,
        offerAvailableUntil: new Date(Date.now() + 4 * 3600000),
        restaurantCity: 'Bengaluru',
        need: {
          id: new Types.ObjectId().toString(),
          institutionId: new Types.ObjectId().toString(),
          institutionName: 'Hope Home',
          institutionCity: 'Bengaluru',
          urgency: 'HIGH',
          unit: 'Meals',
          unallocatedRemaining: 25,
          requiredByDate: new Date(Date.now() + 12 * 3600000),
        },
      })
    );

    const scored = scoreEligibleOfferForNeed({
      eligibilityStatus: 'ELIGIBLE',
      offerQuantity: 25,
      offerAvailableUntil: new Date(Date.now() + 4 * 3600000),
      restaurantCity: 'Bengaluru',
      need: {
        id: new Types.ObjectId().toString(),
        institutionId: new Types.ObjectId().toString(),
        institutionName: 'Hope Home',
        institutionCity: 'Bengaluru',
        urgency: 'HIGH',
        unit: 'Meals',
        unallocatedRemaining: 25,
        requiredByDate: new Date(Date.now() + 12 * 3600000),
      },
    });
    assert.ok(scored.compositeScore > 80);
    assert.equal(scored.factors.distanceSuitability, 90);
    assert.equal(scored.factors.needUrgency, 95);
    assert.equal(scored.factors.quantityCompatibility, 100);
    assert.ok(scored.explanation.includes('Bengaluru'));
  });
});

describe('FoodOffer Routes, Security & Authorization', () => {
  test('blocks unauthenticated requests (401) and non-approved restaurants (403)', async () => {
    const unauth = await reqJson('/api/food-offers/mine');
    assert.equal(unauth.status, 401);

    const restUserId = new Types.ObjectId();
    mockAuthUser(restUserId, 'RESTAURANT_REPRESENTATIVE');
    mock.method(Restaurant, 'findOne', () =>
      Object.assign(
        Promise.resolve({ _id: new Types.ObjectId(), userId: restUserId, applicationStatus: 'SUBMITTED' }),
        {
          select: async () => ({
            _id: new Types.ObjectId(),
            userId: restUserId,
            applicationStatus: 'SUBMITTED',
          }),
        }
      )
    );

    const pendingAttempt = await reqJson('/api/food-offers/mine', {
      headers: { Authorization: `Bearer ${makeToken(restUserId, 'RESTAURANT_REPRESENTATIVE')}` },
    });
    assert.equal(pendingAttempt.status, 403);
  });

  test('blocks donor from creating or accepting food offers and blocks expired offer creation', async () => {
    const donorId = new Types.ObjectId();
    mockAuthUser(donorId, 'DONOR');
    const donorAccept = await reqJson(`/api/food-offers/${new Types.ObjectId()}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${makeToken(donorId, 'DONOR')}` },
      body: JSON.stringify({}),
    });
    assert.equal(donorAccept.status, 403);

    const restUserId = new Types.ObjectId();
    const restaurantId = new Types.ObjectId();
    mockAuthUser(restUserId, 'RESTAURANT_REPRESENTATIVE');
    mock.method(Restaurant, 'findOne', () =>
      Object.assign(
        Promise.resolve({
          _id: restaurantId,
          userId: restUserId,
          restaurantName: 'Annapurna',
          applicationStatus: 'APPROVED',
          doorNumber: '12',
          street: 'Main Rd',
          city: 'Bengaluru',
          district: 'Urban',
          state: 'Karnataka',
          pinCode: '560001',
        }),
        {
          select: async () => ({ _id: restaurantId, applicationStatus: 'APPROVED' }),
        }
      )
    );
    mock.method(FoodOffer, 'findOne', async () => null);

    const expiredRes = await reqJson('/api/food-offers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${makeToken(restUserId, 'RESTAURANT_REPRESENTATIVE')}` },
      body: JSON.stringify({
        itemName: 'Expired Sambar Rice',
        foodCategory: 'COOKED_MEALS',
        quantity: 20,
        unit: 'Meals',
        description: 'Already expired sample batch to verify rejection.',
        preparedAt: new Date(Date.now() - 3 * 3600000).toISOString(),
        availableUntil: new Date(Date.now() - 60000).toISOString(),
        storageType: 'HOT_HELD',
        storageTemperatureCelsius: 62,
        sealedPackaging: true,
        pickupAddress: '12 Main Rd Bengaluru',
      }),
    });
    assert.equal(expiredRes.status, 400);
    assert.equal(expiredRes.body.code, 'FOOD_OFFER_INELIGIBLE');
  });

  test('enforces cross-restaurant isolation (403) and blocks matching for ineligible offers (400)', async () => {
    const restUserId = new Types.ObjectId();
    const myRestId = new Types.ObjectId();
    const otherRestId = new Types.ObjectId();
    const otherOfferId = new Types.ObjectId();
    const myIneligibleOfferId = new Types.ObjectId();

    mockAuthUser(restUserId, 'RESTAURANT_REPRESENTATIVE');
    mock.method(Restaurant, 'findOne', () =>
      Object.assign(
        Promise.resolve({ _id: myRestId, userId: restUserId, applicationStatus: 'APPROVED' }),
        { select: async () => ({ _id: myRestId, applicationStatus: 'APPROVED' }) }
      )
    );

    mock.method(FoodOffer, 'findById', async (id: unknown) => {
      if (String(id) === String(otherOfferId)) {
        return { _id: otherOfferId, restaurantId: otherRestId, offerStatus: 'PUBLISHED' };
      }
      return {
        _id: myIneligibleOfferId,
        restaurantId: myRestId,
        eligibilityStatus: 'INELIGIBLE',
        offerStatus: 'DRAFT',
      };
    });

    const token = makeToken(restUserId, 'RESTAURANT_REPRESENTATIVE');
    const crossRead = await reqJson(`/api/food-offers/${otherOfferId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(crossRead.status, 403);

    const ineligibleMatch = await reqJson(`/api/food-offers/${myIneligibleOfferId}/matching-needs`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(ineligibleMatch.status, 400);
    assert.equal(ineligibleMatch.body.code, 'FOOD_OFFER_INELIGIBLE');
  });

  test('blocks /api/dev-test routes when DEV_TEST_MODE is disabled (404)', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      const statusRes = await reqJson('/api/dev-test/status');
      assert.equal(statusRes.status, 404);
      const seedRes = await reqJson('/api/dev-test/seed', { method: 'POST', body: '{}' });
      assert.equal(seedRes.status, 404);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  test('prevents double-acceptance (409) atomically when offer is already claimed', async () => {
    const instUserId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const offerId = new Types.ObjectId();

    mockAuthUser(instUserId, 'INSTITUTION_REPRESENTATIVE');
    mock.method(Institution, 'findOne', async () => ({
      _id: instId,
      name: 'Hope Orphanage',
      verificationStatus: 'APPROVED',
      isActive: true,
    }));
    mock.method(FoodOffer, 'findById', async () => ({
      _id: offerId,
      eligibilityStatus: 'ELIGIBLE',
      offerStatus: 'PUBLISHED',
      availableUntil: new Date(Date.now() + 4 * 3600000),
      remainingQuantity: 25,
      targetInstitutionId: null,
    }));
    mock.method(FoodOffer, 'findOneAndUpdate', async () => null);
    mock.method(NeedModel, 'find', () => ({ sort: () => ({ lean: async () => [] }) }));

    const raceRes = await reqJson(`/api/institutions/food-offers/${offerId}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${makeToken(instUserId, 'INSTITUTION_REPRESENTATIVE')}` },
      body: JSON.stringify({}),
    });
    assert.equal(raceRes.status, 409);
    assert.equal(raceRes.body.code, 'OFFER_ALREADY_ALLOCATED');
  });
});

describe('Institution cancellation of restaurant contributions', () => {
  test('cancels before receipt confirmation and notifies the restaurant', async () => {
    const institutionUserId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const restaurantUserId = new Types.ObjectId();
    const restaurantId = new Types.ObjectId();
    const offerId = new Types.ObjectId();
    mock.method(Institution, 'findOne', async () => ({
      _id: institutionId, name: 'Hope Home', verificationStatus: 'APPROVED', isActive: true,
    }));
    const offer = {
      _id: offerId, restaurantId, restaurantUserId, restaurantName: 'Fresh Meals',
      itemName: 'Lunch boxes', foodCategory: 'COOKED_MEALS', quantity: 20,
      allocatedQuantity: 20, remainingQuantity: 0, acceptedQuantity: 20,
      unit: 'MEALS', description: 'Lunch', availableUntil: new Date(),
      storageType: 'HOT_HELD', sealedPackaging: true, markedUnsafe: false,
      pickupAddress: 'Bengaluru', eligibilityStatus: 'ELIGIBLE',
      ineligibilityReasons: [], eligibilityRuleChecks: [], offerStatus: 'ACCEPTED',
      acceptedInstitutionId: institutionId, acceptedInstitutionName: 'Hope Home',
      acceptedAt: new Date(), receiptConfirmedAt: null, createdAt: new Date(), updatedAt: new Date(),
    };
    mock.method(FoodOffer, 'findById', async () => offer);
    mock.method(FoodOffer, 'findOneAndUpdate', async (_filter, update) => ({
      ...offer, ...update.$set,
    }));
    const notificationWrites: Array<Record<string, unknown>> = [];
    mock.method(Notification, 'findOneAndUpdate', async (_filter, update) => {
      notificationWrites.push(update.$setOnInsert as Record<string, unknown>);
      return null;
    });
    const institutionQuery = {
      select() { return this; },
      async lean() { return { representatives: [institutionUserId] }; },
    };
    mock.method(Institution, 'findById', () => institutionQuery);

    const cancelled = await cancelFoodOfferByInstitution({
      userId: institutionUserId.toString(), offerId: offerId.toString(),
    });
    assert.equal(cancelled.offerStatus, 'CANCELLED');
    assert.ok(notificationWrites.some((item) =>
      String(item.recipientUserId) === restaurantUserId.toString() &&
      /cancelled the accepted offer/.test(String(item.message))
    ));
  });

  test('a restaurant cancellation loses safely if institution acceptance wins the status race', async () => {
    const userId = new Types.ObjectId();
    const restaurantId = new Types.ObjectId();
    const offerId = new Types.ObjectId();
    mock.method(Restaurant, 'findOne', async () => ({
      _id: restaurantId, userId, restaurantName: 'Fresh Meals', applicationStatus: 'APPROVED',
    }));
    mock.method(FoodOffer, 'findById', async () => ({
      _id: offerId, restaurantId, offerStatus: 'PUBLISHED',
      acceptedInstitutionId: null, itemName: 'Lunch boxes',
    }));
    mock.method(FoodOffer, 'findOneAndUpdate', async () => null);
    await assert.rejects(
      cancelRestaurantFoodOffer({ userId: userId.toString(), offerId: offerId.toString() }),
      /changed before cancellation could be saved/
    );
  });

  test('an institution cannot cancel a restaurant offer after receipt confirmation', async () => {
    const userId = new Types.ObjectId();
    const institutionId = new Types.ObjectId();
    const offerId = new Types.ObjectId();
    mock.method(Institution, 'findOne', async () => ({
      _id: institutionId, name: 'Hope Home', verificationStatus: 'APPROVED', isActive: true,
    }));
    mock.method(FoodOffer, 'findById', async () => ({
      _id: offerId, acceptedInstitutionId: institutionId,
      offerStatus: 'RECEIPT_CONFIRMED', receiptConfirmedAt: new Date(),
    }));
    await assert.rejects(
      cancelFoodOfferByInstitution({ userId: userId.toString(), offerId: offerId.toString() }),
      /can no longer be cancelled/
    );
  });
});
