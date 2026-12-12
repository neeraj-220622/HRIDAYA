import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import test from 'node:test';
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
import { NeedModel } from '../src/features/institution/i-need.model';
import { Notification } from '../src/features/notifications/notification.model';
import { FoodOffer } from '../src/features/restaurant/r-food-offer.model';
import { Institution } from '../src/models/institution.model';
import { Restaurant } from '../src/models/restaurant.model';
import { User } from '../src/models/user.model';
import { signAuthToken } from '../src/services/auth.service';

const app = createApp();

async function requestJson(
  method: string,
  urlPath: string,
  options?: { token?: string; body?: unknown }
) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  try {
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method,
      headers: {
        ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options?.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json();
    return { status: res.status, data };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function futureDateStr(): string {
  const d = new Date(Date.now() + 7 * 86400000);
  return d.toISOString().slice(0, 10);
}

test('Conditional Restaurant targeting in Institution requests enforces validation, visibility, and authorization', async () => {
  const instRepId = new Types.ObjectId();
  const instId = new Types.ObjectId();
  const approvedRestUserId = new Types.ObjectId();
  const approvedRestId = new Types.ObjectId();
  const otherRestUserId = new Types.ObjectId();
  const otherRestId = new Types.ObjectId();
  const unapprovedRestId = new Types.ObjectId();
  const donorId = new Types.ObjectId();

  const instToken = signAuthToken(instRepId.toString(), 'INSTITUTION_REPRESENTATIVE');
  const approvedRestToken = signAuthToken(
    approvedRestUserId.toString(),
    'RESTAURANT_REPRESENTATIVE'
  );
  const otherRestToken = signAuthToken(
    otherRestUserId.toString(),
    'RESTAURANT_REPRESENTATIVE'
  );
  const donorToken = signAuthToken(donorId.toString(), 'DONOR');

  const storedNeeds = new Map<string, Record<string, unknown>>();
  const sentNotifs: Array<Record<string, unknown>> = [];

  const origUserFind = User.findById;
  const origInstFindOne = Institution.findOne;
  const origInstFindById = Institution.findById;
  const origInstFind = Institution.find;
  const origRestFindOne = Restaurant.findOne;
  const origNeedCreate = NeedModel.create;
  const origNeedFind = NeedModel.find;
  const origNeedFindById = NeedModel.findById;
  const origOfferFindOne = FoodOffer.findOne;
  const origNotifFindOneAndUpdate = Notification.findOneAndUpdate;

  (User as unknown as { findById: unknown }).findById = (id: string) => ({
    select: async () => {
      if (id === instRepId.toString())
        return { _id: instRepId, role: 'INSTITUTION_REPRESENTATIVE', isActive: true };
      if (id === approvedRestUserId.toString())
        return { _id: approvedRestUserId, role: 'RESTAURANT_REPRESENTATIVE', isActive: true };
      if (id === otherRestUserId.toString())
        return { _id: otherRestUserId, role: 'RESTAURANT_REPRESENTATIVE', isActive: true };
      if (id === donorId.toString())
        return { _id: donorId, role: 'DONOR', isActive: true };
      return null;
    },
  });

  const instDoc = {
    _id: instId,
    name: 'Sunrise Home',
    institutionType: 'ORPHANAGE',
    isActive: true,
    verificationStatus: 'APPROVED',
    representatives: [instRepId],
    address: { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
    location: { area: 'MVP Colony', latitude: 17.74, longitude: 83.33 },
  };

  (Institution as unknown as { findOne: unknown }).findOne = async () => instDoc;
  (Institution as unknown as { findById: unknown }).findById = async (id: string) =>
    String(id) === instId.toString() ? instDoc : null;
  (Institution as unknown as { find: unknown }).find = () => ({
    select: () => ({
      lean: async () => [instDoc],
    }),
    lean: async () => [instDoc],
  });

  (Restaurant as unknown as { findOne: unknown }).findOne = (q: Record<string, unknown>) => {
    let found: Record<string, unknown> | null = null;
    if (q._id && String(q._id) === approvedRestId.toString() && q.applicationStatus === 'APPROVED') {
      found = {
        _id: approvedRestId,
        userId: approvedRestUserId,
        restaurantName: 'Green Leaf',
        applicationStatus: 'APPROVED',
        isActive: true,
        address: { city: 'Visakhapatnam', state: 'Andhra Pradesh', street: 'Beach Rd' },
      };
    } else if (q.userId && String(q.userId) === approvedRestUserId.toString()) {
      found = {
        _id: approvedRestId,
        userId: approvedRestUserId,
        restaurantName: 'Green Leaf',
        applicationStatus: 'APPROVED',
        isActive: true,
        address: { city: 'Visakhapatnam', state: 'Andhra Pradesh', street: 'Beach Rd' },
      };
    } else if (q.userId && String(q.userId) === otherRestUserId.toString()) {
      found = {
        _id: otherRestId,
        userId: otherRestUserId,
        restaurantName: 'Other Kitchen',
        applicationStatus: 'APPROVED',
        isActive: true,
        address: { city: 'Visakhapatnam', state: 'Andhra Pradesh', street: 'RK Beach' },
      };
    }
    return Object.assign(Promise.resolve(found), {
      select: () => Object.assign(Promise.resolve(found), { lean: async () => found }),
      lean: async () => found,
    });
  };

  (NeedModel as unknown as { create: unknown }).create = async (doc: Record<string, unknown>) => {
    const id = new Types.ObjectId();
    const full = {
      _id: id,
      ...doc,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    storedNeeds.set(id.toString(), full);
    return full;
  };

  (NeedModel as unknown as { find: unknown }).find = (query: Record<string, unknown>) => {
    const all = Array.from(storedNeeds.values()).filter((n) => {
      if (query.requestAudience && typeof query.requestAudience === 'object') {
        if ('$ne' in query.requestAudience && n.requestAudience === query.requestAudience.$ne) {
          return false;
        }
      }
      return true;
    });
    return {
      sort: () => ({
        lean: async () => all,
      }),
    };
  };

  (NeedModel as unknown as { findById: unknown }).findById = async (id: string) =>
    storedNeeds.get(String(id)) ?? null;

  (FoodOffer as unknown as { findOne: unknown }).findOne = async () => null;
  (Notification as unknown as { findOneAndUpdate: unknown }).findOneAndUpdate = async (
    _f: unknown,
    u: { $setOnInsert?: Record<string, unknown> }
  ) => {
    if (u?.$setOnInsert) sentNotifs.push(u.$setOnInsert);
    return null;
  };

  try {
    // 1. Mixed food + non-food items with requestAudience must be rejected (400)
    const mixedRes = await requestJson('POST', '/api/institutions/needs', {
      token: instToken,
      body: {
        title: 'Mixed Food and Clothes',
        description: 'Request with both food and clothing items.',
        urgency: 'MEDIUM',
        requiredByDate: futureDateStr(),
        requestAudience: 'SPECIFIC_RESTAURANT',
        targetRestaurantId: approvedRestId.toString(),
        items: [
          { itemName: 'Rice', category: 'GROCERIES', quantityRequired: 20, unit: 'kg' },
          { itemName: 'Shirts', category: 'CLOTHING', quantityRequired: 10, unit: 'pieces' },
        ],
      },
    });
    assert.equal(mixedRes.status, 400);

    // 2. ANY_ELIGIBLE_RESTAURANT with targetRestaurantId must be rejected (400)
    const invalidCombo = await requestJson('POST', '/api/institutions/needs', {
      token: instToken,
      body: {
        title: 'Invalid Audience Combo',
        description: 'All food request with invalid targeting combo.',
        urgency: 'MEDIUM',
        requiredByDate: futureDateStr(),
        requestAudience: 'ANY_ELIGIBLE_RESTAURANT',
        targetRestaurantId: approvedRestId.toString(),
        items: [{ itemName: 'Cooked Rice', category: 'FOOD', quantityRequired: 20, unit: 'meals' }],
      },
    });
    assert.equal(invalidCombo.status, 400);

    // 3. Unapproved restaurant cannot be targeted (400)
    const unapprovedTarget = await requestJson('POST', '/api/institutions/needs', {
      token: instToken,
      body: {
        title: 'Unapproved Target',
        description: 'Targeting an unapproved restaurant should fail.',
        urgency: 'MEDIUM',
        requiredByDate: futureDateStr(),
        requestAudience: 'SPECIFIC_RESTAURANT',
        targetRestaurantId: unapprovedRestId.toString(),
        items: [{ itemName: 'Cooked Rice', category: 'FOOD', quantityRequired: 20, unit: 'meals' }],
      },
    });
    assert.equal(unapprovedTarget.status, 400);

    // 4. Valid SPECIFIC_RESTAURANT request succeeds (201) and notifies targeted restaurant
    const targetedCreate = await requestJson('POST', '/api/institutions/needs', {
      token: instToken,
      body: {
        title: 'Evening Dinner Meals',
        description: 'Freshly cooked vegetarian dinner meals for 40 children.',
        urgency: 'HIGH',
        requiredByDate: futureDateStr(),
        requestAudience: 'SPECIFIC_RESTAURANT',
        targetRestaurantId: approvedRestId.toString(),
        items: [{ itemName: 'Veg Meals', category: 'FOOD', quantityRequired: 40, unit: 'meals' }],
      },
    });
    assert.equal(targetedCreate.status, 201);
    const targetedNeedId = targetedCreate.data.data.need.id;
    assert.equal(targetedCreate.data.data.need.requestAudience, 'SPECIFIC_RESTAURANT');
    assert.equal(targetedCreate.data.data.need.targetRestaurantId, approvedRestId.toString());
    assert.equal(targetedCreate.data.data.need.targetRestaurantName, 'Green Leaf');

    // 5. Targeted Restaurant sees it with isDirectRequestToMe = true; unrelated Restaurant does NOT
    const targetList = await requestJson('GET', '/api/food-offers/matching-needs', {
      token: approvedRestToken,
    });
    assert.equal(targetList.status, 200);
    assert.equal(targetList.data.data.needs.length, 1);
    assert.equal(targetList.data.data.needs[0].isDirectRequestToMe, true);

    const otherList = await requestJson('GET', '/api/food-offers/matching-needs', {
      token: otherRestToken,
    });
    assert.equal(otherList.status, 200);
    assert.equal(otherList.data.data.needs.length, 0);

    // 6. Unrelated Restaurant cannot directly create a FoodOffer against the targeted Need (403)
    const forbiddenOffer = await requestJson('POST', '/api/food-offers', {
      token: otherRestToken,
      body: {
        itemName: 'Veg Meals',
        foodCategory: 'COOKED_MEALS',
        quantity: 20,
        unit: 'Meals',
        description: 'Attempting to fulfil another restaurant targeted request.',
        preparedAt: new Date(Date.now() - 30 * 60000).toISOString(),
        availableUntil: new Date(Date.now() + 4 * 3600000).toISOString(),
        storageType: 'HOT_HELD',
        storageTemperatureCelsius: 65,
        pickupAddress: 'RK Beach Road, Visakhapatnam',
        sealedPackaging: true,
        markedUnsafe: false,
        preferredDeliveryMethod: 'INSTITUTION_PICKUP',
        targetNeedId: targetedNeedId,
      },
    });
    assert.equal(forbiddenOffer.status, 403);

    // 7. Public Donor direct GET /api/needs/:needId rejects SPECIFIC_RESTAURANT (404)
    const donorDirect = await requestJson('GET', `/api/needs/${targetedNeedId}`, {
      token: donorToken,
    });
    assert.equal(donorDirect.status, 404);
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFind;
    (Institution as unknown as { findOne: unknown }).findOne = origInstFindOne;
    (Institution as unknown as { findById: unknown }).findById = origInstFindById;
    (Institution as unknown as { find: unknown }).find = origInstFind;
    (Restaurant as unknown as { findOne: unknown }).findOne = origRestFindOne;
    (NeedModel as unknown as { create: unknown }).create = origNeedCreate;
    (NeedModel as unknown as { find: unknown }).find = origNeedFind;
    (NeedModel as unknown as { findById: unknown }).findById = origNeedFindById;
    (FoodOffer as unknown as { findOne: unknown }).findOne = origOfferFindOne;
    (Notification as unknown as { findOneAndUpdate: unknown }).findOneAndUpdate = origNotifFindOneAndUpdate;
  }
});
