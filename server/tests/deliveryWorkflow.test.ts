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
import { Notification } from '../src/features/notifications/notification.model';
import { FoodOffer } from '../src/features/restaurant/r-food-offer.model';
import { Donation } from '../src/models/donation.model';
import { Institution } from '../src/models/institution.model';
import { User } from '../src/models/user.model';
import { signAuthToken } from '../src/services/auth.service';
import { contributionStore } from '../src/features/institution/i-contribution.service';

const app = createApp();

async function postStage(
  targetType: 'donation' | 'food-offer',
  targetId: string,
  stage: string,
  token: string,
  travelConfirmed = stage === 'PICKUP_INITIATED' || stage === 'OUT_FOR_DELIVERY'
) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/pickup/${targetType}/${targetId}/stage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ stage, travelConfirmed }),
    });
    const data = await res.json();
    return { status: res.status, data };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Delivery tracking Case A & Case B workflows across Donor, Restaurant, and Institution', async () => {
  const donorId = new Types.ObjectId();
  const restaurantUserId = new Types.ObjectId();
  const instRepId = new Types.ObjectId();
  const otherUserId = new Types.ObjectId();
  const institutionId = new Types.ObjectId();

  const donorToken = signAuthToken(donorId.toString(), 'DONOR');
  const restaurantToken = signAuthToken(restaurantUserId.toString(), 'RESTAURANT_REPRESENTATIVE');
  const instToken = signAuthToken(instRepId.toString(), 'INSTITUTION_REPRESENTATIVE');
  const otherDonorToken = signAuthToken(otherUserId.toString(), 'DONOR');

  const pickupDonationId = new Types.ObjectId();
  const selfDonationId = new Types.ObjectId();
  const pendingDonationId = new Types.ObjectId();
  const pickupOfferId = new Types.ObjectId();
  const selfOfferId = new Types.ObjectId();

  const donations = new Map<string, Record<string, unknown>>([
    [
      pickupDonationId.toString(),
      {
        _id: pickupDonationId,
        donorId,
        institutionId,
        donationKind: 'DIRECT_OFFER',
        itemName: 'Rice Bags',
        needTitle: 'Rice Bags',
        quantity: 10,
        unit: 'kg',
        status: 'ACCEPTED',
        preferredDeliveryMethod: 'PICKUP_BY_INSTITUTION',
        method: 'PICKUP_BY_INSTITUTION',
        pickupCoordination: null,
      },
    ],
    [
      selfDonationId.toString(),
      {
        _id: selfDonationId,
        donorId,
        institutionId,
        donationKind: 'DIRECT_OFFER',
        itemName: 'Blankets',
        needTitle: 'Blankets',
        quantity: 5,
        unit: 'pieces',
        status: 'ACCEPTED',
        preferredDeliveryMethod: 'DELIVER_BY_DONOR',
        method: 'DELIVER_BY_DONOR',
        pickupCoordination: null,
      },
    ],
    [
      pendingDonationId.toString(),
      {
        _id: pendingDonationId,
        donorId,
        institutionId,
        donationKind: 'DIRECT_OFFER',
        itemName: 'Notebooks',
        needTitle: 'Notebooks',
        quantity: 20,
        unit: 'units',
        status: 'SUBMITTED',
        preferredDeliveryMethod: 'PICKUP_BY_INSTITUTION',
        method: 'PICKUP_BY_INSTITUTION',
        pickupCoordination: null,
      },
    ],
  ]);

  const offers = new Map<string, Record<string, unknown>>([
    [
      pickupOfferId.toString(),
      {
        _id: pickupOfferId,
        restaurantUserId,
        acceptedInstitutionId: institutionId,
        itemName: 'Cooked Meals',
        unit: 'meals',
        acceptedQuantity: 30,
        offerStatus: 'ACCEPTED',
        preferredDeliveryMethod: 'INSTITUTION_PICKUP',
        pickupCoordination: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        availableUntil: new Date(Date.now() + 86400000),
        preparedAt: new Date(),
        save: async function () {
          return this;
        },
      },
    ],
    [
      selfOfferId.toString(),
      {
        _id: selfOfferId,
        restaurantUserId,
        acceptedInstitutionId: institutionId,
        itemName: 'Packed Lunch',
        unit: 'packs',
        acceptedQuantity: 25,
        offerStatus: 'ACCEPTED',
        preferredDeliveryMethod: 'RESTAURANT_DELIVER',
        pickupCoordination: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        availableUntil: new Date(Date.now() + 86400000),
        preparedAt: new Date(),
        save: async function () {
          return this;
        },
      },
    ],
  ]);

  const origUserFindById = User.findById;
  const origInstFindOne = Institution.findOne;
  const origDonationFindById = Donation.findById;
  const origDonationFindOneAndUpdate = Donation.findOneAndUpdate;
  const origDonationUpdateOne = Donation.updateOne;
  const origOfferFindById = FoodOffer.findById;
  const origOfferFindOneAndUpdate = FoodOffer.findOneAndUpdate;
  const origOfferUpdateOne = FoodOffer.updateOne;
  const origNotifFindOneAndUpdate = Notification.findOneAndUpdate;
  const origContribFindById = contributionStore.findById;
  const origClaimForReceipt = contributionStore.claimContributionForReceipt;

  (User as unknown as { findById: unknown }).findById = (id: string) => ({
    select: async () => {
      if (id === donorId.toString()) return { _id: donorId, role: 'DONOR', isActive: true };
      if (id === otherUserId.toString()) return { _id: otherUserId, role: 'DONOR', isActive: true };
      if (id === restaurantUserId.toString())
        return { _id: restaurantUserId, role: 'RESTAURANT_REPRESENTATIVE', isActive: true };
      if (id === instRepId.toString())
        return { _id: instRepId, role: 'INSTITUTION_REPRESENTATIVE', isActive: true };
      return null;
    },
  });

  (Institution as unknown as { findOne: unknown }).findOne = (query: Record<string, unknown>) => {
    const matchesInst = !query._id || String(query._id) === institutionId.toString();
    const repOr = query.$or as Array<Record<string, unknown>> | undefined;
    const userMatches = repOr
      ? repOr.some((c) => String(c.representatives ?? c['representativeProfile.userId']) === instRepId.toString())
      : query.representatives
        ? String(query.representatives) === instRepId.toString()
        : matchesInst;
    const res =
      matchesInst && userMatches
        ? { _id: institutionId, name: 'Care Home', representatives: [instRepId], isActive: true, verificationStatus: 'APPROVED' }
        : null;
    return Object.assign(Promise.resolve(res), {
      select: () => ({ lean: async () => res }),
      lean: async () => res,
    });
  };

  (Donation as unknown as { findById: unknown }).findById = async (id: string) =>
    donations.get(String(id)) ?? null;

  (Donation as unknown as { findOneAndUpdate: unknown }).findOneAndUpdate = async (
    filter: Record<string, unknown>,
    update: { $set: Record<string, unknown> }
  ) => {
    const doc = donations.get(String(filter._id));
    if (!doc) return null;
    Object.assign(doc, update.$set);
    return doc;
  };

  (Donation as unknown as { updateOne: unknown }).updateOne = async (
    filter: Record<string, unknown>,
    update: { $set: Record<string, unknown> }
  ) => {
    const doc = donations.get(String(filter._id));
    if (!doc) return { modifiedCount: 0 };
    if (update.$set.deliveredAt) doc.deliveredAt = update.$set.deliveredAt;
    if (doc.pickupCoordination && typeof doc.pickupCoordination === 'object') {
      const pc = doc.pickupCoordination as Record<string, unknown>;
      if (update.$set['pickupCoordination.status']) pc.status = update.$set['pickupCoordination.status'];
      if (update.$set['pickupCoordination.deliveredAt']) pc.deliveredAt = update.$set['pickupCoordination.deliveredAt'];
      if (update.$set['pickupCoordination.completedAt']) pc.completedAt = update.$set['pickupCoordination.completedAt'];
    }
    return { modifiedCount: 1 };
  };

  (FoodOffer as unknown as { findById: unknown }).findById = async (id: string) =>
    offers.get(String(id)) ?? null;

  (FoodOffer as unknown as { findOneAndUpdate: unknown }).findOneAndUpdate = async (
    filter: Record<string, unknown>,
    update: { $set: Record<string, unknown> }
  ) => {
    const doc = offers.get(String(filter._id));
    if (!doc) return null;
    Object.assign(doc, update.$set);
    return doc;
  };

  (FoodOffer as unknown as { updateOne: unknown }).updateOne = async () => ({ modifiedCount: 1 });

  (Notification as unknown as { findOneAndUpdate: unknown }).findOneAndUpdate = async () => null;

  contributionStore.findById = async (id: string) =>
    (donations.get(id) as never) ?? null;

  contributionStore.claimContributionForReceipt = async (params) => {
    const doc = donations.get(params.contributionId);
    if (!doc || doc.status === 'RECEIPT_CONFIRMED') return null;
    doc.status = 'RECEIPT_CONFIRMED';
    doc.receivedQuantity = params.receivedQuantity;
    return doc as never;
  };

  try {
    // Negative: travelConfirmed=false must be rejected with 400
    const missingTravelCheck = await postStage('donation', pickupDonationId.toString(), 'PICKUP_INITIATED', instToken, false);
    assert.equal(missingTravelCheck.status, 400);

    // Negative: cannot initiate pickup before acceptance
    const preAccept = await postStage('donation', pendingDonationId.toString(), 'PICKUP_INITIATED', instToken);
    assert.equal(preAccept.status, 409);

    // Negative: wrong user (403)
    const wrongUser = await postStage('donation', pickupDonationId.toString(), 'PICKED_UP', otherDonorToken);
    assert.equal(wrongUser.status, 403);

    // Negative: Donor cannot click PICKED_UP before PICKUP_INITIATED
    const earlyPickup = await postStage('donation', pickupDonationId.toString(), 'PICKED_UP', donorToken);
    assert.equal(earlyPickup.status, 409);

    // Negative: Institution cannot mark COMPLETED before PICKED_UP
    const earlyComplete = await postStage('donation', pickupDonationId.toString(), 'COMPLETED', instToken);
    assert.equal(earlyComplete.status, 409);

    // Case A (Donor): Initiate Pickup -> Picked Up -> Mark Delivered
    const dInit = await postStage('donation', pickupDonationId.toString(), 'PICKUP_INITIATED', instToken);
    assert.equal(dInit.status, 200);
    assert.equal(dInit.data.data.coordination.status, 'PICKUP_INITIATED');

    const dPicked = await postStage('donation', pickupDonationId.toString(), 'PICKED_UP', donorToken);
    assert.equal(dPicked.status, 200);
    assert.equal(dPicked.data.data.coordination.status, 'PICKED_UP');

    // Negative: duplicate Picked Up blocked
    const dPickedDup = await postStage('donation', pickupDonationId.toString(), 'PICKED_UP', donorToken);
    assert.equal(dPickedDup.status, 409);

    const dComplete = await postStage('donation', pickupDonationId.toString(), 'COMPLETED', instToken);
    assert.equal(dComplete.status, 200);
    assert.equal(dComplete.data.data.coordination.status, 'COMPLETED');
    assert.equal(dComplete.data.data.coordination.recordStatus, 'RECEIPT_CONFIRMED');

    // Negative: completed contribution cannot be updated again
    const dAfterComplete = await postStage('donation', pickupDonationId.toString(), 'COMPLETED', instToken);
    assert.equal(dAfterComplete.status, 409);

    // Case A (Restaurant): Initiate Pickup -> Picked Up -> Mark Delivered
    const rInit = await postStage('food-offer', pickupOfferId.toString(), 'PICKUP_INITIATED', instToken);
    assert.equal(rInit.status, 200);
    const rPicked = await postStage('food-offer', pickupOfferId.toString(), 'PICKED_UP', restaurantToken);
    assert.equal(rPicked.status, 200);
    const rComplete = await postStage('food-offer', pickupOfferId.toString(), 'COMPLETED', instToken);
    assert.equal(rComplete.status, 200);
    assert.equal(rComplete.data.data.coordination.recordStatus, 'RECEIPT_CONFIRMED');

    // Case B (Donor Self-Delivery): Negative checks first
    const selfInitBlocked = await postStage('donation', selfDonationId.toString(), 'PICKUP_INITIATED', instToken);
    assert.equal(selfInitBlocked.status, 409);
    const selfCompleteEarly = await postStage('donation', selfDonationId.toString(), 'COMPLETED', instToken);
    assert.equal(selfCompleteEarly.status, 409);

    // Case B (Donor): On the Way -> Confirm Delivery
    const dWay = await postStage('donation', selfDonationId.toString(), 'OUT_FOR_DELIVERY', donorToken);
    assert.equal(dWay.status, 200);
    assert.equal(dWay.data.data.coordination.status, 'OUT_FOR_DELIVERY');
    const dWayDup = await postStage('donation', selfDonationId.toString(), 'OUT_FOR_DELIVERY', donorToken);
    assert.equal(dWayDup.status, 409);
    const dSelfComplete = await postStage('donation', selfDonationId.toString(), 'COMPLETED', instToken);
    assert.equal(dSelfComplete.status, 200);
    assert.equal(dSelfComplete.data.data.coordination.recordStatus, 'RECEIPT_CONFIRMED');

    // Case B (Restaurant Self-Delivery): On the Way -> Confirm Delivery
    const rWay = await postStage('food-offer', selfOfferId.toString(), 'OUT_FOR_DELIVERY', restaurantToken);
    assert.equal(rWay.status, 200);
    const rSelfComplete = await postStage('food-offer', selfOfferId.toString(), 'COMPLETED', instToken);
    assert.equal(rSelfComplete.status, 200);
    assert.equal(rSelfComplete.data.data.coordination.recordStatus, 'RECEIPT_CONFIRMED');
  } finally {
    (User as unknown as { findById: unknown }).findById = origUserFindById;
    (Institution as unknown as { findOne: unknown }).findOne = origInstFindOne;
    (Donation as unknown as { findById: unknown }).findById = origDonationFindById;
    (Donation as unknown as { findOneAndUpdate: unknown }).findOneAndUpdate = origDonationFindOneAndUpdate;
    (Donation as unknown as { updateOne: unknown }).updateOne = origDonationUpdateOne;
    (FoodOffer as unknown as { findById: unknown }).findById = origOfferFindById;
    (FoodOffer as unknown as { findOneAndUpdate: unknown }).findOneAndUpdate = origOfferFindOneAndUpdate;
    (FoodOffer as unknown as { updateOne: unknown }).updateOne = origOfferUpdateOne;
    (Notification as unknown as { findOneAndUpdate: unknown }).findOneAndUpdate = origNotifFindOneAndUpdate;
    contributionStore.findById = origContribFindById;
    contributionStore.claimContributionForReceipt = origClaimForReceipt;
  }
});
