import crypto from 'node:crypto';
import type { Response } from 'express';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { AppError } from '../middleware/error.middleware';
import {
  createNotificationSafe,
  notifyInstitutionRepresentatives,
} from '../features/notifications/notification.service';
import { FoodOffer } from '../features/restaurant/r-food-offer.model';
import { Donation } from '../models/donation.model';
import { Institution } from '../models/institution.model';
import { User, type UserRole } from '../models/user.model';
import { generateDonationReceiptPdf } from './donationReceiptPdf.service';
import { emailDeliveryStore } from './email.service';
import {
  openPrivateBinaryForDelivery,
  savePrivateBinary,
  sendPrivateBinaryResponse,
} from './privateDocumentStorage.service';
import type {
  DeliveryOtpStatus,
  IDeliveryVerification,
  IDigitalReceiptMetadata,
  IPickupCoordination,
  IPickupCoordinationProposal,
  PickupCoordinationStatus,
  PickupParticipantRole,
} from '../models/pickupCoordination.subschema';

export type PickupTargetType = 'donation' | 'food-offer';
export type CanonicalFulfillmentMethod = 'INSTITUTION_PICKUP' | 'SELF_DELIVERY';
export type PickupHandoverStage =
  | 'PICKUP_INITIATED'
  | 'PICKUP_IN_PROGRESS'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'COMPLETED';

export function resolveCanonicalFulfillmentMethod(params: {
  targetType: PickupTargetType;
  preferredDeliveryMethod?: string | null;
  method?: string | null;
  confirmedMethod?: string | null;
}): CanonicalFulfillmentMethod {
  const candidates = [
    params.confirmedMethod,
    params.preferredDeliveryMethod,
    params.method,
  ];
  for (const raw of candidates) {
    const upper = (raw ?? '').trim().toUpperCase();
    if (!upper) continue;
    if (
      upper === 'PICKUP_BY_INSTITUTION' ||
      upper === 'INSTITUTION_PICKUP' ||
      upper === 'PICKUP'
    ) {
      return 'INSTITUTION_PICKUP';
    }
    if (
      upper === 'DELIVER_BY_DONOR' ||
      upper === 'RESTAURANT_DELIVER' ||
      upper === 'SELF_DELIVERY' ||
      upper === 'DELIVERY' ||
      upper === 'RESTAURANT_DELIVERY'
    ) {
      return 'SELF_DELIVERY';
    }
  }
  return params.targetType === 'food-offer' ? 'INSTITUTION_PICKUP' : 'SELF_DELIVERY';
}

export interface SafePickupProposalDto {
  proposalVersion: number;
  method: string;
  scheduledDate: string;
  scheduledTimeSlot: string;
  pickupLocation: string;
  instructions: string | null;
  proposedByUserId: string;
  proposedByRole: PickupParticipantRole;
  proposedAt: string;
  respondedByUserId: string | null;
  respondedByRole: PickupParticipantRole | null;
  respondedAt: string | null;
  responseStatus: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'SUPERSEDED';
  rejectionReason: string | null;
}

export interface SafeDeliveryVerificationDto {
  travelConfirmedAt: string | null;
  travelConfirmedByRole: PickupParticipantRole | null;
  travelAcknowledgementText: string | null;
  otpStatus: DeliveryOtpStatus;
  otpRecipientRole: PickupParticipantRole | null;
  otpRequestedAt: string | null;
  otpExpiresAt: string | null;
  otpResendAvailableAt: string | null;
  otpAttemptCount: number;
  otpVerifiedAt: string | null;
  finalAcknowledgementAt: string | null;
  finalAcknowledgementByRole: PickupParticipantRole | null;
  finalAcknowledgementText: string | null;
}

export interface SafeDigitalReceiptDto {
  receiptNumber: string;
  generatedAt: string;
  sizeBytes: number;
  available: boolean;
}

export interface SafePickupCoordinationDto {
  targetType: PickupTargetType;
  targetId: string;
  recordStatus: string;
  fulfillmentMethod: CanonicalFulfillmentMethod;
  status: PickupCoordinationStatus;
  currentVersion: number;
  awaitingResponseFrom: PickupParticipantRole | null;
  activeProposal: SafePickupProposalDto | null;
  confirmedDetails: {
    proposalVersion: number;
    method: string;
    scheduledDate: string;
    scheduledTimeSlot: string;
    pickupLocation: string;
    instructions: string | null;
    confirmedAt: string;
  } | null;
  history: SafePickupProposalDto[];
  pickedUpAt: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  deliveryVerification: SafeDeliveryVerificationDto | null;
  digitalReceipt: SafeDigitalReceiptDto | null;
}

function serializeProposal(
  p: IPickupCoordinationProposal
): SafePickupProposalDto {
  return {
    proposalVersion: p.proposalVersion,
    method: p.method,
    scheduledDate: p.scheduledDate,
    scheduledTimeSlot: p.scheduledTimeSlot,
    pickupLocation: p.pickupLocation,
    instructions: p.instructions ?? null,
    proposedByUserId: String(p.proposedByUserId),
    proposedByRole: p.proposedByRole,
    proposedAt: new Date(p.proposedAt).toISOString(),
    respondedByUserId: p.respondedByUserId ? String(p.respondedByUserId) : null,
    respondedByRole: p.respondedByRole ?? null,
    respondedAt: p.respondedAt ? new Date(p.respondedAt).toISOString() : null,
    responseStatus: p.responseStatus,
    rejectionReason: p.rejectionReason ?? null,
  };
}

export function serializePickupCoordination(
  targetType: PickupTargetType,
  targetId: string,
  recordStatus: string,
  raw?: IPickupCoordination | null,
  fulfillmentMethod?: CanonicalFulfillmentMethod
): SafePickupCoordinationDto {
  const coord: IPickupCoordination = raw ?? {
    status: 'NOT_SCHEDULED',
    currentVersion: 0,
    activeProposal: null,
    confirmedDetails: null,
    history: [],
    pickedUpAt: null,
    deliveredAt: null,
    completedAt: null,
  };

  let awaitingResponseFrom: PickupParticipantRole | null = null;
  if (
    coord.activeProposal &&
    coord.activeProposal.responseStatus === 'PENDING'
  ) {
    if (coord.activeProposal.proposedByRole === 'INSTITUTION') {
      awaitingResponseFrom = targetType === 'food-offer' ? 'RESTAURANT' : 'DONOR';
    } else {
      awaitingResponseFrom = 'INSTITUTION';
    }
  }

  const resolvedFulfillmentMethod =
    fulfillmentMethod ??
    resolveCanonicalFulfillmentMethod({
      targetType,
      confirmedMethod: coord.confirmedDetails?.method ?? coord.activeProposal?.method,
    });

  return {
    targetType,
    targetId,
    recordStatus,
    fulfillmentMethod: resolvedFulfillmentMethod,
    status: coord.status,
    currentVersion: coord.currentVersion,
    awaitingResponseFrom,
    activeProposal: coord.activeProposal
      ? serializeProposal(coord.activeProposal)
      : null,
    confirmedDetails: coord.confirmedDetails
      ? {
          proposalVersion: coord.confirmedDetails.proposalVersion,
          method: coord.confirmedDetails.method,
          scheduledDate: coord.confirmedDetails.scheduledDate,
          scheduledTimeSlot: coord.confirmedDetails.scheduledTimeSlot,
          pickupLocation: coord.confirmedDetails.pickupLocation,
          instructions: coord.confirmedDetails.instructions ?? null,
          confirmedAt: new Date(coord.confirmedDetails.confirmedAt).toISOString(),
        }
      : null,
    history: (coord.history ?? []).map(serializeProposal),
    pickedUpAt: coord.pickedUpAt ? new Date(coord.pickedUpAt).toISOString() : null,
    deliveredAt: coord.deliveredAt
      ? new Date(coord.deliveredAt).toISOString()
      : null,
    completedAt: coord.completedAt
      ? new Date(coord.completedAt).toISOString()
      : null,
    deliveryVerification: coord.deliveryVerification
      ? {
          travelConfirmedAt: coord.deliveryVerification.travelConfirmedAt
            ? new Date(coord.deliveryVerification.travelConfirmedAt).toISOString()
            : null,
          travelConfirmedByRole:
            coord.deliveryVerification.travelConfirmedByRole ?? null,
          travelAcknowledgementText:
            coord.deliveryVerification.travelAcknowledgementText ?? null,
          otpStatus: coord.deliveryVerification.otpStatus ?? 'NONE',
          otpRecipientRole: coord.deliveryVerification.otpRecipientRole ?? null,
          otpRequestedAt: coord.deliveryVerification.otpRequestedAt
            ? new Date(coord.deliveryVerification.otpRequestedAt).toISOString()
            : null,
          otpExpiresAt: coord.deliveryVerification.otpExpiresAt
            ? new Date(coord.deliveryVerification.otpExpiresAt).toISOString()
            : null,
          otpResendAvailableAt: coord.deliveryVerification.otpResendAvailableAt
            ? new Date(coord.deliveryVerification.otpResendAvailableAt).toISOString()
            : null,
          otpAttemptCount: coord.deliveryVerification.otpAttemptCount ?? 0,
          otpVerifiedAt: coord.deliveryVerification.otpVerifiedAt
            ? new Date(coord.deliveryVerification.otpVerifiedAt).toISOString()
            : null,
          finalAcknowledgementAt: coord.deliveryVerification.finalAcknowledgementAt
            ? new Date(coord.deliveryVerification.finalAcknowledgementAt).toISOString()
            : null,
          finalAcknowledgementByRole:
            coord.deliveryVerification.finalAcknowledgementByRole ?? null,
          finalAcknowledgementText:
            coord.deliveryVerification.finalAcknowledgementText ?? null,
        }
      : null,
    digitalReceipt: coord.digitalReceipt?.receiptNumber
      ? {
          receiptNumber: coord.digitalReceipt.receiptNumber,
          generatedAt: new Date(coord.digitalReceipt.generatedAt).toISOString(),
          sizeBytes: coord.digitalReceipt.sizeBytes,
          available: true,
        }
      : null,
  };
}

async function resolveInstitutionActorCheck(
  userId: string,
  institutionId?: Types.ObjectId | null
): Promise<boolean> {
  if (!institutionId || !Types.ObjectId.isValid(userId)) return false;
  const userObjId = new Types.ObjectId(userId);
  const inst = await Institution.findOne({
    _id: institutionId,
    isActive: true,
    verificationStatus: 'APPROVED',
    $or: [
      { representatives: userObjId },
      { 'representativeProfile.userId': userObjId },
    ],
  })
    .select('_id')
    .lean();
  return Boolean(inst);
}

interface ParticipantContext {
  targetType: PickupTargetType;
  targetId: string;
  actorRole: PickupParticipantRole;
  contributorUserId: string;
  institutionId: Types.ObjectId | null;
  recordTitle: string;
  recordStatus: string;
  fulfillmentMethod: CanonicalFulfillmentMethod;
  allowsScheduling: boolean;
  allowsStageAdvance: boolean;
  coordination: IPickupCoordination;
  saveCoordination: (
    nextCoord: IPickupCoordination,
    nextLegacyFields: {
      recordStatus?: string;
      method?: string;
      scheduledDate?: string;
      scheduledTimeSlot?: string;
      instructions?: string | null;
      deliveredAt?: Date | null;
      updatedByRole?: 'RESTAURANT' | 'INSTITUTION';
    },
    expectedVersion?: number,
    expectedCoordStatus?: PickupCoordinationStatus
  ) => Promise<void>;
  completeContribution: (now: Date) => Promise<string>;
}

async function loadParticipantContext(
  targetType: PickupTargetType,
  targetId: string,
  userId: string
): Promise<ParticipantContext> {
  if (!Types.ObjectId.isValid(targetId)) {
    throw new AppError('Invalid coordination target identifier', 400);
  }
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid authenticated user', 401);
  }

  if (targetType === 'donation') {
    const donation = await Donation.findById(targetId);
    if (!donation) {
      throw new AppError('Donation record not found', 404);
    }

    const isDonorOwner = String(donation.donorId) === userId;
    const isInstOwner =
      !isDonorOwner &&
      (await resolveInstitutionActorCheck(userId, donation.institutionId));

    if (!isDonorOwner && !isInstOwner) {
      throw new AppError(
        'You are not an authorized participant in this pickup coordination',
        403
      );
    }

    const actorRole: PickupParticipantRole = isDonorOwner ? 'DONOR' : 'INSTITUTION';
    const currentCoord: IPickupCoordination = donation.pickupCoordination
      ? (JSON.parse(JSON.stringify(donation.pickupCoordination)) as IPickupCoordination)
      : {
          status: 'NOT_SCHEDULED',
          currentVersion: 0,
          activeProposal: null,
          confirmedDetails: null,
          history: [],
          pickedUpAt: null,
          deliveredAt: null,
          completedAt: null,
        };

    const handoverLocked = [
      'PICKUP_INITIATED',
      'PICKUP_IN_PROGRESS',
      'PICKED_UP',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'COMPLETED',
    ].includes(currentCoord.status);
    const allowedForScheduling =
      !handoverLocked &&
      ['ACCEPTED', 'PICKUP_ARRANGED', 'IN_TRANSIT'].includes(donation.status);
    const allowedForStage = ['ACCEPTED', 'PICKUP_ARRANGED', 'IN_TRANSIT'].includes(
      donation.status
    );
    const fulfillmentMethod = resolveCanonicalFulfillmentMethod({
      targetType: 'donation',
      preferredDeliveryMethod: donation.preferredDeliveryMethod,
      method: donation.method,
      confirmedMethod: currentCoord.confirmedDetails?.method,
    });

    return {
      targetType: 'donation',
      targetId: String(donation._id),
      actorRole,
      contributorUserId: String(donation.donorId),
      institutionId: donation.institutionId,
      recordTitle: donation.itemName || donation.needTitle,
      recordStatus: donation.status,
      fulfillmentMethod,
      allowsScheduling: allowedForScheduling,
      allowsStageAdvance: allowedForStage,
      coordination: currentCoord,
      saveCoordination: async (nextCoord, legacy, expectedVersion, expectedCoordStatus) => {
        const filter: Record<string, unknown> = { _id: donation._id };
        if (expectedVersion !== undefined) {
          filter['pickupCoordination.currentVersion'] = expectedVersion;
        }
        if (expectedCoordStatus !== undefined) {
          if (expectedCoordStatus === 'NOT_SCHEDULED') {
            filter.$or = [
              { 'pickupCoordination.status': 'NOT_SCHEDULED' },
              { pickupCoordination: null },
              { pickupCoordination: { $exists: false } },
            ];
          } else {
            filter['pickupCoordination.status'] = expectedCoordStatus;
          }
        }

        const setFields: Record<string, unknown> = {
          pickupCoordination: nextCoord,
        };
        if (legacy.recordStatus) setFields.status = legacy.recordStatus;
        if (legacy.method) setFields.method = legacy.method;
        if (legacy.scheduledDate) setFields.scheduledDateLabel = legacy.scheduledDate;
        if (legacy.scheduledTimeSlot)
          setFields.scheduledTimeSlot = legacy.scheduledTimeSlot;
        if (legacy.deliveredAt !== undefined)
          setFields.deliveredAt = legacy.deliveredAt;
        if (legacy.scheduledDate && legacy.scheduledTimeSlot) {
          const parsed = new Date(legacy.scheduledDate);
          setFields.pickupDetails = {
            method: legacy.method ?? donation.method,
            scheduledDate: Number.isNaN(parsed.getTime())
              ? legacy.scheduledDate
              : parsed,
            timeWindow: legacy.scheduledTimeSlot,
            notes: legacy.instructions ?? null,
          };
        }

        const updated = await Donation.findOneAndUpdate(
          filter,
          { $set: setFields },
          { new: true }
        );
        if (!updated) {
          throw new AppError(
            'Pickup proposal was updated concurrently. Refresh and try again.',
            409,
            'STALE_PICKUP_PROPOSAL'
          );
        }
      },
      completeContribution: async (now) => {
        await Donation.updateOne(
          { _id: donation._id },
          {
            $set: {
              deliveredAt: now,
              'pickupCoordination.status': 'COMPLETED',
              'pickupCoordination.deliveredAt': now,
              'pickupCoordination.completedAt': now,
            },
          }
        );
        let actingInstUserId = userId;
        if (actorRole !== 'INSTITUTION' && donation.institutionId) {
          const instDoc = (await Institution.findById(donation.institutionId)
            .select('representativeProfile representatives')
            .lean()) as {
            representativeProfile?: { userId?: Types.ObjectId };
            representatives?: Types.ObjectId[];
          } | null;
          const repId =
            instDoc?.representativeProfile?.userId ?? instDoc?.representatives?.[0];
          if (repId) {
            actingInstUserId = String(repId);
          }
        }
        const { confirmContributionReceipt } = await import(
          '../features/institution/i-contribution.service'
        );
        const res = await confirmContributionReceipt(actingInstUserId, String(donation._id), {
          receivedQuantity: donation.quantity,
        });
        return res.contribution.status;
      },
    };
  }

  // food-offer
  const offer = await FoodOffer.findById(targetId);
  if (!offer) {
    throw new AppError('Food offer not found', 404);
  }

  const isRestOwner = String(offer.restaurantUserId) === userId;
  const instTarget = offer.acceptedInstitutionId ?? offer.targetInstitutionId ?? null;
  const isInstOwner =
    !isRestOwner && (await resolveInstitutionActorCheck(userId, instTarget));

  if (!isRestOwner && !isInstOwner) {
    throw new AppError(
      'You are not an authorized participant in this food offer coordination',
      403
    );
  }
  if (!offer.acceptedInstitutionId) {
    throw new AppError(
      'Pickup coordination requires an institution to accept this food offer first',
      409
    );
  }

  const actorRole: PickupParticipantRole = isRestOwner ? 'RESTAURANT' : 'INSTITUTION';
  const currentCoord: IPickupCoordination = offer.pickupCoordination
    ? (JSON.parse(JSON.stringify(offer.pickupCoordination)) as IPickupCoordination)
    : {
        status: 'NOT_SCHEDULED',
        currentVersion: 0,
        activeProposal: null,
        confirmedDetails: null,
        history: [],
        pickedUpAt: null,
        deliveredAt: null,
        completedAt: null,
      };

  const allowedForScheduling = ['ACCEPTED', 'PICKUP_SCHEDULED'].includes(
    offer.offerStatus
  );
  const allowedForStage = ['ACCEPTED', 'PICKUP_SCHEDULED', 'IN_TRANSIT'].includes(
    offer.offerStatus
  );
  const fulfillmentMethod = resolveCanonicalFulfillmentMethod({
    targetType: 'food-offer',
    preferredDeliveryMethod: offer.preferredDeliveryMethod,
    method: offer.pickupDetails?.method,
    confirmedMethod: currentCoord.confirmedDetails?.method,
  });

  return {
    targetType: 'food-offer',
    targetId: String(offer._id),
    actorRole,
    contributorUserId: String(offer.restaurantUserId),
    institutionId: offer.acceptedInstitutionId,
    recordTitle: offer.itemName,
    recordStatus: offer.offerStatus,
    fulfillmentMethod,
    allowsScheduling: allowedForScheduling,
    allowsStageAdvance: allowedForStage,
    coordination: currentCoord,
    saveCoordination: async (nextCoord, legacy, expectedVersion, expectedCoordStatus) => {
      const filter: Record<string, unknown> = { _id: offer._id };
      if (expectedVersion !== undefined) {
        filter['pickupCoordination.currentVersion'] = expectedVersion;
      }
      if (expectedCoordStatus !== undefined) {
        if (expectedCoordStatus === 'NOT_SCHEDULED') {
          filter.$or = [
            { 'pickupCoordination.status': 'NOT_SCHEDULED' },
            { pickupCoordination: null },
            { pickupCoordination: { $exists: false } },
          ];
        } else {
          filter['pickupCoordination.status'] = expectedCoordStatus;
        }
      }

      const setFields: Record<string, unknown> = {
        pickupCoordination: nextCoord,
      };
      if (legacy.recordStatus) setFields.offerStatus = legacy.recordStatus;
      if (legacy.scheduledDate && legacy.scheduledTimeSlot) {
        setFields.pickupDetails = {
          method:
            legacy.method === 'RESTAURANT_DELIVER'
              ? 'RESTAURANT_DELIVER'
              : 'INSTITUTION_PICKUP',
          scheduledDate: legacy.scheduledDate,
          scheduledTimeSlot: legacy.scheduledTimeSlot,
          ...(legacy.instructions ? { notes: legacy.instructions } : {}),
          updatedByRole: legacy.updatedByRole ?? 'RESTAURANT',
          updatedAt: new Date(),
        };
      }

      const updated = await FoodOffer.findOneAndUpdate(
        filter,
        { $set: setFields },
        { new: true }
      );
      if (!updated) {
        throw new AppError(
          'Pickup proposal was updated concurrently. Refresh and try again.',
          409,
          'STALE_PICKUP_PROPOSAL'
        );
      }
    },
    completeContribution: async (now) => {
      await FoodOffer.updateOne(
        { _id: offer._id },
        {
          $set: {
            'pickupCoordination.deliveredAt': now,
          },
        }
      );
      let actingInstUserId = userId;
      if (actorRole !== 'INSTITUTION' && offer.acceptedInstitutionId) {
        const instDoc = (await Institution.findById(offer.acceptedInstitutionId)
          .select('representativeProfile representatives')
          .lean()) as {
          representativeProfile?: { userId?: Types.ObjectId };
          representatives?: Types.ObjectId[];
        } | null;
        const repId =
          instDoc?.representativeProfile?.userId ?? instDoc?.representatives?.[0];
        if (repId) {
          actingInstUserId = String(repId);
        }
      }
      const { confirmFoodOfferReceiptByInstitution } = await import(
        '../features/restaurant/r-food-offer.service'
      );
      const res = await confirmFoodOfferReceiptByInstitution({
        userId: actingInstUserId,
        offerId: String(offer._id),
        receivedQuantity: offer.acceptedQuantity,
      });
      return res.offerStatus;
    },
  };
}

function getDestinationForParty(
  targetType: PickupTargetType,
  targetId: string,
  role: PickupParticipantRole
): string {
  if (role === 'INSTITUTION') {
    return targetType === 'food-offer'
      ? '/institution/offers'
      : `/institution/donations/${targetId}`;
  }
  if (role === 'RESTAURANT') {
    return `/restaurant/offers/${targetId}`;
  }
  return targetType === 'donation'
    ? `/donor?tab=giving&donationId=${encodeURIComponent(targetId)}`
    : '/donor?tab=giving';
}

export async function getPickupCoordinationState(params: {
  targetType: PickupTargetType;
  targetId: string;
  userId: string;
}): Promise<SafePickupCoordinationDto> {
  const ctx = await loadParticipantContext(
    params.targetType,
    params.targetId,
    params.userId
  );
  return serializePickupCoordination(
    ctx.targetType,
    ctx.targetId,
    ctx.recordStatus,
    ctx.coordination,
    ctx.fulfillmentMethod
  );
}

export async function proposePickupSchedule(params: {
  targetType: PickupTargetType;
  targetId: string;
  userId: string;
  method: string;
  scheduledDate: string;
  scheduledTimeSlot: string;
  pickupLocation: string;
  instructions?: string | null;
}): Promise<SafePickupCoordinationDto> {
  const ctx = await loadParticipantContext(
    params.targetType,
    params.targetId,
    params.userId
  );

  if (!ctx.allowsScheduling) {
    throw new AppError(
      `Cannot propose or change pickup schedule when status is ${ctx.recordStatus}`,
      409,
      'INVALID_PICKUP_TRANSITION'
    );
  }

  const now = new Date();
  const prevCoord = ctx.coordination;
  const hadConfirmed = Boolean(
    prevCoord.confirmedDetails ||
      prevCoord.status === 'CONFIRMED' ||
      prevCoord.status === 'ACCEPTED'
  );
  const nextVersion = (prevCoord.currentVersion ?? 0) + 1;

  // Mark any pending previous proposal as superseded in history
  const updatedHistory = (prevCoord.history ?? []).map((entry) =>
    entry.responseStatus === 'PENDING'
      ? { ...entry, responseStatus: 'SUPERSEDED' as const }
      : entry
  );

  const newProposal: IPickupCoordinationProposal = {
    proposalVersion: nextVersion,
    method: params.method.trim(),
    scheduledDate: params.scheduledDate.trim(),
    scheduledTimeSlot: params.scheduledTimeSlot.trim(),
    pickupLocation: params.pickupLocation.trim(),
    instructions: params.instructions?.trim() || null,
    proposedByUserId: new Types.ObjectId(params.userId),
    proposedByRole: ctx.actorRole,
    proposedAt: now,
    respondedByUserId: null,
    respondedByRole: null,
    respondedAt: null,
    responseStatus: 'PENDING',
    rejectionReason: null,
  };

  updatedHistory.push(newProposal);

  const nextCoord: IPickupCoordination = {
    status: hadConfirmed ? 'RESCHEDULE_REQUESTED' : 'PROPOSED',
    currentVersion: nextVersion,
    activeProposal: newProposal,
    // Modifying confirmed pickup invalidates previous acceptance cleanly
    confirmedDetails: null,
    history: updatedHistory,
    pickedUpAt: prevCoord.pickedUpAt ?? null,
    deliveredAt: prevCoord.deliveredAt ?? null,
    completedAt: prevCoord.completedAt ?? null,
  };

  await ctx.saveCoordination(
    nextCoord,
    {},
    prevCoord.currentVersion > 0 ? prevCoord.currentVersion : undefined
  );

  const notifTitle = hadConfirmed
    ? 'Pickup details updated â€” confirmation needed'
    : 'New pickup schedule proposed';
  const notifMessage = `${ctx.actorRole === 'INSTITUTION' ? 'The Institution' : ctx.actorRole === 'RESTAURANT' ? 'The Restaurant partner' : 'The Donor'} proposed ${params.scheduledDate} (${params.scheduledTimeSlot}) for ${ctx.recordTitle}.`;
  const eventType = hadConfirmed ? 'PICKUP_UPDATED' : 'PICKUP_PROPOSED';

  if (ctx.actorRole === 'INSTITUTION') {
    const otherRole: PickupParticipantRole =
      ctx.targetType === 'food-offer' ? 'RESTAURANT' : 'DONOR';
    await createNotificationSafe({
      recipientUserId: ctx.contributorUserId,
      eventKey: `pickup-prop-${ctx.targetType}-${ctx.targetId}-v${nextVersion}-${ctx.contributorUserId}`,
      eventType,
      toastType: 'INFO',
      title: notifTitle,
      message: notifMessage,
      relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
      relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
      destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, otherRole),
    });
  } else if (ctx.institutionId) {
    await notifyInstitutionRepresentatives(ctx.institutionId, (uid) => ({
      eventKey: `pickup-prop-${ctx.targetType}-${ctx.targetId}-v${nextVersion}-${uid}`,
      eventType,
      toastType: 'INFO',
      title: notifTitle,
      message: notifMessage,
      relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
      relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
      destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, 'INSTITUTION'),
    }));
  }

  return serializePickupCoordination(
    ctx.targetType,
    ctx.targetId,
    ctx.recordStatus,
    nextCoord,
    ctx.fulfillmentMethod
  );
}

export async function respondToPickupProposal(params: {
  targetType: PickupTargetType;
  targetId: string;
  userId: string;
  action: 'ACCEPT' | 'REJECT';
  proposalVersion: number;
  rejectionReason?: string;
}): Promise<SafePickupCoordinationDto> {
  const ctx = await loadParticipantContext(
    params.targetType,
    params.targetId,
    params.userId
  );

  if (!ctx.allowsScheduling) {
    throw new AppError(
      `Pickup proposal cannot be responded to in ${ctx.recordStatus} status`,
      409,
      'INVALID_PICKUP_TRANSITION'
    );
  }

  const coord = ctx.coordination;
  const active = coord.activeProposal;
  if (!active || coord.currentVersion !== params.proposalVersion) {
    throw new AppError(
      'This pickup proposal is stale or superseded. Refresh to view the latest schedule.',
      409,
      'STALE_PICKUP_PROPOSAL'
    );
  }

  if (active.responseStatus !== 'PENDING') {
    throw new AppError(
      `This proposal has already been ${active.responseStatus.toLowerCase()}`,
      409,
      'STALE_PICKUP_PROPOSAL'
    );
  }

  if (active.proposedByRole === ctx.actorRole) {
    throw new AppError(
      'Only the other participating party can accept or reject this pickup proposal',
      403,
      'PICKUP_SELF_APPROVAL_FORBIDDEN'
    );
  }

  if (params.action === 'REJECT' && (!params.rejectionReason || params.rejectionReason.trim().length < 3)) {
    throw new AppError(
      'A rejection reason of at least 3 characters is required',
      400,
      'REJECTION_REASON_REQUIRED'
    );
  }

  const now = new Date();
  const nextResponseStatus = params.action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED';
  const cleanedReason =
    params.action === 'REJECT' ? params.rejectionReason!.trim() : null;

  const respondedProposal: IPickupCoordinationProposal = {
    ...active,
    respondedByUserId: new Types.ObjectId(params.userId),
    respondedByRole: ctx.actorRole,
    respondedAt: now,
    responseStatus: nextResponseStatus,
    rejectionReason: cleanedReason,
  };

  const nextHistory = (coord.history ?? []).map((entry) =>
    entry.proposalVersion === active.proposalVersion ? respondedProposal : entry
  );

  const nextCoord: IPickupCoordination =
    params.action === 'ACCEPT'
      ? {
          status: 'CONFIRMED',
          currentVersion: coord.currentVersion,
          activeProposal: respondedProposal,
          confirmedDetails: {
            proposalVersion: active.proposalVersion,
            method: active.method,
            scheduledDate: active.scheduledDate,
            scheduledTimeSlot: active.scheduledTimeSlot,
            pickupLocation: active.pickupLocation,
            instructions: active.instructions ?? null,
            confirmedAt: now,
          },
          history: nextHistory,
          pickedUpAt: coord.pickedUpAt ?? null,
          deliveredAt: coord.deliveredAt ?? null,
          completedAt: coord.completedAt ?? null,
        }
      : {
          status: 'REJECTED',
          currentVersion: coord.currentVersion,
          activeProposal: respondedProposal,
          confirmedDetails: null,
          history: nextHistory,
          pickedUpAt: coord.pickedUpAt ?? null,
          deliveredAt: coord.deliveredAt ?? null,
          completedAt: coord.completedAt ?? null,
        };

  // Keep Donation.status separate from pickup confirmation (never overwrite Donation.status during pickup proposal/confirmation).
  const nextRecordStatus =
    params.action === 'ACCEPT' && ctx.targetType === 'food-offer'
      ? 'PICKUP_SCHEDULED'
      : undefined;

  await ctx.saveCoordination(
    nextCoord,
    params.action === 'ACCEPT'
      ? {
          ...(nextRecordStatus ? { recordStatus: nextRecordStatus } : {}),
          method: active.method,
          scheduledDate: active.scheduledDate,
          scheduledTimeSlot: active.scheduledTimeSlot,
          instructions: active.instructions ?? null,
          updatedByRole: ctx.actorRole === 'RESTAURANT' ? 'RESTAURANT' : 'INSTITUTION',
        }
      : {},
    coord.currentVersion
  );

  if (params.action === 'ACCEPT') {
    const contributorRole: PickupParticipantRole =
      ctx.targetType === 'food-offer' ? 'RESTAURANT' : 'DONOR';
    await createNotificationSafe({
      recipientUserId: ctx.contributorUserId,
      eventKey: `pickup-acc-${ctx.targetType}-${ctx.targetId}-v${active.proposalVersion}-${ctx.contributorUserId}`,
      eventType: 'PICKUP_ACCEPTED',
      toastType: 'SUCCESS',
      title: 'Pickup confirmed',
      message: `Pickup confirmed for ${active.scheduledDate} (${active.scheduledTimeSlot}) for ${ctx.recordTitle}.`,
      relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
      relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
      destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, contributorRole),
    });

    if (ctx.institutionId) {
      await notifyInstitutionRepresentatives(ctx.institutionId, (uid) => ({
        eventKey: `pickup-acc-${ctx.targetType}-${ctx.targetId}-v${active.proposalVersion}-${uid}`,
        eventType: 'PICKUP_ACCEPTED',
        toastType: 'SUCCESS',
        title: 'Pickup confirmed',
        message: `Mutual pickup confirmed for ${active.scheduledDate} (${active.scheduledTimeSlot}) for ${ctx.recordTitle}.`,
        relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
        relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
        destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, 'INSTITUTION'),
      }));
    }
  } else {
    // Reject notifies proposing party
    if (active.proposedByRole === 'INSTITUTION' && ctx.institutionId) {
      await notifyInstitutionRepresentatives(ctx.institutionId, (uid) => ({
        eventKey: `pickup-rej-${ctx.targetType}-${ctx.targetId}-v${active.proposalVersion}-${uid}`,
        eventType: 'PICKUP_REJECTED',
        toastType: 'WARNING',
        title: 'Pickup proposal declined',
        message: `Proposed pickup for ${ctx.recordTitle} was declined: ${cleanedReason}`,
        relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
        relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
        destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, 'INSTITUTION'),
      }));
    } else {
      const proposerRole: PickupParticipantRole =
        ctx.targetType === 'food-offer' ? 'RESTAURANT' : 'DONOR';
      await createNotificationSafe({
        recipientUserId: ctx.contributorUserId,
        eventKey: `pickup-rej-${ctx.targetType}-${ctx.targetId}-v${active.proposalVersion}-${ctx.contributorUserId}`,
        eventType: 'PICKUP_REJECTED',
        toastType: 'WARNING',
        title: 'Pickup proposal declined',
        message: `Proposed pickup for ${ctx.recordTitle} was declined: ${cleanedReason}`,
        relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
        relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
        destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, proposerRole),
      });
    }
  }

  return serializePickupCoordination(
    ctx.targetType,
    ctx.targetId,
    nextRecordStatus ?? ctx.recordStatus,
    nextCoord,
    ctx.fulfillmentMethod
  );
}

const PRE_HANDOVER_STATES: ReadonlySet<PickupCoordinationStatus> = new Set([
  'NOT_SCHEDULED',
  'PROPOSED',
  'ACCEPTED',
  'CONFIRMED',
]);

export async function advancePickupHandoverStage(params: {
  targetType: PickupTargetType;
  targetId: string;
  userId: string;
  stage: PickupHandoverStage;
  travelConfirmed?: boolean;
}): Promise<SafePickupCoordinationDto> {
  const ctx = await loadParticipantContext(
    params.targetType,
    params.targetId,
    params.userId
  );

  if (!ctx.allowsStageAdvance) {
    throw new AppError(
      `Cannot update delivery stage when status is ${ctx.recordStatus}`,
      409,
      'INVALID_PICKUP_TRANSITION'
    );
  }

  const coord = ctx.coordination;
  const isInstitutionPickup = ctx.fulfillmentMethod === 'INSTITUTION_PICKUP';
  const contributorRole: PickupParticipantRole =
    ctx.targetType === 'food-offer' ? 'RESTAURANT' : 'DONOR';

  // Legacy compatibility for existing mutual-schedule handover stages
  if (params.stage === 'PICKUP_IN_PROGRESS') {
    if (!PRE_HANDOVER_STATES.has(coord.status)) {
      throw new AppError(
        `Mutual pickup confirmation is required before marking PICKUP_IN_PROGRESS (current state: ${coord.status})`,
        409,
        'PICKUP_CONFIRMATION_REQUIRED'
      );
    }
    const now = new Date();
    const nextCoord: IPickupCoordination = {
      ...coord,
      status: 'PICKUP_IN_PROGRESS',
    };
    const nextRecordStatus =
      ctx.targetType === 'food-offer' ? 'IN_TRANSIT' : undefined;
    await ctx.saveCoordination(nextCoord, {
      ...(nextRecordStatus ? { recordStatus: nextRecordStatus } : {}),
    });
    return serializePickupCoordination(
      ctx.targetType,
      ctx.targetId,
      nextRecordStatus ?? ctx.recordStatus,
      nextCoord,
      ctx.fulfillmentMethod
    );
  }

  if (params.stage === 'DELIVERED') {
    if (
      !['CONFIRMED', 'ACCEPTED', 'PICKUP_INITIATED', 'PICKUP_IN_PROGRESS', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(
        coord.status
      )
    ) {
      throw new AppError(
        `Cannot mark DELIVERED from current state: ${coord.status}`,
        409,
        'PICKUP_CONFIRMATION_REQUIRED'
      );
    }
    const now = new Date();
    const nextCoord: IPickupCoordination = {
      ...coord,
      status: 'DELIVERED',
      pickedUpAt: coord.pickedUpAt ?? now,
      deliveredAt: now,
    };
    await ctx.saveCoordination(nextCoord, {
      recordStatus: 'DELIVERED',
      deliveredAt: now,
    });
    if (ctx.institutionId) {
      await notifyInstitutionRepresentatives(ctx.institutionId, (uid) => ({
        eventKey: `pickup-del-${ctx.targetType}-${ctx.targetId}-${uid}`,
        eventType: 'DONATION_DELIVERED',
        toastType: 'INFO',
        title: 'Delivery marked complete',
        message: `${ctx.recordTitle} has been delivered and is ready for physical receipt confirmation.`,
        relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
        relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
        destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, 'INSTITUTION'),
      }));
    }
    return serializePickupCoordination(
      ctx.targetType,
      ctx.targetId,
      'DELIVERED',
      nextCoord,
      ctx.fulfillmentMethod
    );
  }

  const normalizedStage = params.stage;

  if (normalizedStage === 'PICKUP_INITIATED') {
    if (!isInstitutionPickup) {
      throw new AppError(
        'Initiate Pickup is only available when Request Pickup is selected',
        409,
        'INVALID_DELIVERY_METHOD'
      );
    }
    if (ctx.actorRole !== 'INSTITUTION') {
      throw new AppError(
        'Only the receiving institution can initiate pickup',
        403,
        'FORBIDDEN_DELIVERY_ACTION'
      );
    }
    if (params.travelConfirmed !== true) {
      throw new AppError(
        'Please confirm that your institution representative will personally collect this contribution from the donor.',
        400,
        'TRAVEL_CONFIRMATION_REQUIRED'
      );
    }
    if (!PRE_HANDOVER_STATES.has(coord.status)) {
      throw new AppError(
        `Pickup has already been initiated or completed (current state: ${coord.status})`,
        409,
        'INVALID_PICKUP_TRANSITION'
      );
    }
  } else if (normalizedStage === 'PICKED_UP') {
    if (!isInstitutionPickup && coord.status !== 'PICKUP_IN_PROGRESS') {
      throw new AppError(
        'Picked Up confirmation is only available when Request Pickup is selected',
        409,
        'INVALID_DELIVERY_METHOD'
      );
    }
    if (ctx.actorRole === 'INSTITUTION') {
      throw new AppError(
        'Only the contributing donor or restaurant can confirm physical pickup',
        403,
        'FORBIDDEN_DELIVERY_ACTION'
      );
    }
    if (
      coord.status !== 'PICKUP_INITIATED' &&
      coord.status !== 'PICKUP_IN_PROGRESS'
    ) {
      throw new AppError(
        `Institution must initiate pickup before confirming Picked Up (current state: ${coord.status})`,
        409,
        'PICKUP_INITIATION_REQUIRED'
      );
    }
  } else if (normalizedStage === 'OUT_FOR_DELIVERY') {
    if (isInstitutionPickup) {
      throw new AppError(
        'On the Way is only available when Deliver Myself is selected',
        409,
        'INVALID_DELIVERY_METHOD'
      );
    }
    if (ctx.actorRole === 'INSTITUTION') {
      throw new AppError(
        'Only the contributing donor or restaurant can mark On the Way',
        403,
        'FORBIDDEN_DELIVERY_ACTION'
      );
    }
    if (params.travelConfirmed !== true) {
      throw new AppError(
        'Please confirm that you will personally deliver this contribution to the institution.',
        400,
        'TRAVEL_CONFIRMATION_REQUIRED'
      );
    }
    if (!PRE_HANDOVER_STATES.has(coord.status)) {
      throw new AppError(
        `Contribution has already been marked on the way or completed (current state: ${coord.status})`,
        409,
        'INVALID_PICKUP_TRANSITION'
      );
    }
  } else if (normalizedStage === 'COMPLETED') {
    if (ctx.actorRole !== 'INSTITUTION') {
      throw new AppError(
        'Only the receiving institution can confirm final delivery',
        403,
        'FORBIDDEN_DELIVERY_ACTION'
      );
    }
    if (isInstitutionPickup && coord.status !== 'PICKED_UP') {
      throw new AppError(
        `Donor or Restaurant must confirm Picked Up before marking delivered (current state: ${coord.status})`,
        409,
        'PICKUP_CONFIRMATION_REQUIRED'
      );
    }
    if (!isInstitutionPickup && coord.status !== 'OUT_FOR_DELIVERY') {
      throw new AppError(
        `Donor or Restaurant must mark On the Way before confirming delivery (current state: ${coord.status})`,
        409,
        'OUT_FOR_DELIVERY_REQUIRED'
      );
    }
  }

  const now = new Date();
  const nextVerification: IDeliveryVerification | null =
    normalizedStage === 'OUT_FOR_DELIVERY' || normalizedStage === 'PICKUP_INITIATED'
      ? {
          ...(coord.deliveryVerification ?? {}),
          travelConfirmedByUserId: new Types.ObjectId(params.userId),
          travelConfirmedByRole: ctx.actorRole,
          travelConfirmedAt: now,
          travelAcknowledgementText:
            normalizedStage === 'OUT_FOR_DELIVERY'
              ? 'I confirm that I will personally deliver this contribution to the institution.'
              : 'I confirm that our institution representative will personally collect this contribution from the donor.',
          otpStatus: coord.deliveryVerification?.otpStatus ?? 'NONE',
        }
      : coord.deliveryVerification ?? null;

  const nextCoord: IPickupCoordination = {
    ...coord,
    status: normalizedStage,
    pickedUpAt:
      normalizedStage === 'PICKED_UP' || normalizedStage === 'COMPLETED'
        ? coord.pickedUpAt ?? now
        : coord.pickedUpAt ?? null,
    deliveredAt:
      normalizedStage === 'COMPLETED' ? now : coord.deliveredAt ?? null,
    completedAt:
      normalizedStage === 'COMPLETED' ? now : coord.completedAt ?? null,
    deliveryVerification: nextVerification,
  };

  if (normalizedStage === 'COMPLETED') {
    const completedRecordStatus = await ctx.completeContribution(now);
    return serializePickupCoordination(
      ctx.targetType,
      ctx.targetId,
      completedRecordStatus,
      nextCoord,
      ctx.fulfillmentMethod
    );
  }

  let nextRecordStatus: string | undefined;
  if (
    ctx.targetType === 'food-offer' &&
    (normalizedStage === 'PICKED_UP' || normalizedStage === 'OUT_FOR_DELIVERY')
  ) {
    nextRecordStatus = 'IN_TRANSIT';
  }

  await ctx.saveCoordination(
    nextCoord,
    {
      ...(nextRecordStatus ? { recordStatus: nextRecordStatus } : {}),
    },
    undefined,
    coord.status
  );

  if (normalizedStage === 'PICKUP_INITIATED') {
    await createNotificationSafe({
      recipientUserId: ctx.contributorUserId,
      eventKey: `pickup-initiated-${ctx.targetType}-${ctx.targetId}-${ctx.contributorUserId}`,
      eventType: 'PICKUP_STAGE_UPDATED',
      toastType: 'INFO',
      title: 'Pickup initiated by institution',
      message: `Institution is coming to collect your contribution (${ctx.recordTitle}).`,
      relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
      relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
      destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, contributorRole),
    });
  } else if (normalizedStage === 'PICKED_UP' && ctx.institutionId) {
    await notifyInstitutionRepresentatives(ctx.institutionId, (uid) => ({
      eventKey: `pickup-pickedup-${ctx.targetType}-${ctx.targetId}-${uid}`,
      eventType: 'PICKUP_UPDATED',
      toastType: 'INFO',
      title: 'Contribution picked up',
      message: `${ctx.recordTitle} was picked up and awaits final delivery confirmation.`,
      relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
      relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
      destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, 'INSTITUTION'),
    }));
  } else if (normalizedStage === 'OUT_FOR_DELIVERY' && ctx.institutionId) {
    await notifyInstitutionRepresentatives(ctx.institutionId, (uid) => ({
      eventKey: `pickup-ontheway-${ctx.targetType}-${ctx.targetId}-${uid}`,
      eventType: 'PICKUP_STAGE_UPDATED',
      toastType: 'INFO',
      title: 'Contribution is on the way',
      message: `${ctx.recordTitle} is on the way for delivery to your institution.`,
      relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
      relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
      destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, 'INSTITUTION'),
    }));
  }

  return serializePickupCoordination(
    ctx.targetType,
    ctx.targetId,
    nextRecordStatus ?? ctx.recordStatus,
    nextCoord,
    ctx.fulfillmentMethod
  );
}

const DELIVERY_OTP_TTL_MS = 10 * 60 * 1000;
const DELIVERY_OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const DELIVERY_OTP_SEND_WINDOW_MS = 15 * 60 * 1000;
const DELIVERY_OTP_MAX_SENDS_PER_WINDOW = 5;
const DELIVERY_OTP_MAX_ATTEMPTS = 5;

const WORKFLOW_A_INST_ACK_TEXT =
  "We acknowledge receipt of this contribution and confirm that these resources will be used solely for the welfare and benefit of the people under our organization's care, and not for personal or selfish purposes.";
const WORKFLOW_B_DONOR_ACK_TEXT =
  'I acknowledge that the institution has collected this contribution and agree that the donated resources are intended solely for the welfare and benefit of the people under its care.';

function hashDeliveryOtp(
  targetType: PickupTargetType,
  targetId: string,
  otp: string
): string {
  return crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(`delivery-otp:${targetType}:${targetId}:${otp.trim()}`)
    .digest('hex');
}

function deliveryHashesEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function resolveTargetOtpHash(
  targetType: PickupTargetType,
  targetId: string
): Promise<string | null> {
  if (!Types.ObjectId.isValid(targetId)) return null;
  const objId = new Types.ObjectId(targetId);
  if (targetType === 'donation') {
    const doc = (await Donation.collection.findOne(
      { _id: objId },
      { projection: { 'pickupCoordination.deliveryVerification.otpHash': 1 } }
    )) as {
      pickupCoordination?: { deliveryVerification?: { otpHash?: string | null } | null } | null;
    } | null;
    return doc?.pickupCoordination?.deliveryVerification?.otpHash ?? null;
  }
  const doc = (await FoodOffer.collection.findOne(
    { _id: objId },
    { projection: { 'pickupCoordination.deliveryVerification.otpHash': 1 } }
  )) as {
    pickupCoordination?: { deliveryVerification?: { otpHash?: string | null } | null } | null;
  } | null;
  return doc?.pickupCoordination?.deliveryVerification?.otpHash ?? null;
}

async function resolveOtpRecipientEmail(params: {
  recipientRole: PickupParticipantRole;
  contributorUserId: string;
  institutionId: Types.ObjectId | null;
}): Promise<{ email: string; name: string }> {
  if (params.recipientRole !== 'INSTITUTION') {
    const user = (await User.findById(params.contributorUserId)
      .select('email name')
      .lean()) as { email?: string; name?: string } | null;
    if (!user?.email) {
      throw new AppError(
        'Registered email for the contributor could not be found for OTP delivery',
        409,
        'OTP_RECIPIENT_EMAIL_MISSING'
      );
    }
    return { email: user.email, name: user.name ?? 'Contributor' };
  }

  if (!params.institutionId) {
    throw new AppError(
      'Receiving institution details are missing for OTP delivery',
      409,
      'OTP_RECIPIENT_EMAIL_MISSING'
    );
  }
  const inst = (await Institution.findById(params.institutionId)
    .select('email name representativeProfile representatives')
    .lean()) as {
    email?: string;
    name?: string;
    representativeProfile?: { userId?: Types.ObjectId };
    representatives?: Types.ObjectId[];
  } | null;
  if (inst?.email) {
    return { email: inst.email, name: inst.name ?? 'Institution' };
  }
  const repUserId = inst?.representativeProfile?.userId ?? inst?.representatives?.[0];
  if (repUserId) {
    const repUser = (await User.findById(repUserId).select('email name').lean()) as {
      email?: string;
      name?: string;
    } | null;
    if (repUser?.email) {
      return { email: repUser.email, name: inst?.name ?? repUser.name ?? 'Institution' };
    }
  }
  throw new AppError(
    'Registered email for the receiving institution could not be found for OTP delivery',
    409,
    'OTP_RECIPIENT_EMAIL_MISSING'
  );
}

async function ensureDigitalReceiptForTarget(params: {
  targetType: PickupTargetType;
  targetId: string;
  coord: IPickupCoordination;
  fulfillmentMethod: CanonicalFulfillmentMethod;
}): Promise<IDigitalReceiptMetadata | null> {
  if (params.coord.digitalReceipt?.storageKey && params.coord.digitalReceipt?.receiptNumber) {
    return params.coord.digitalReceipt;
  }

  const now = new Date();
  const dateCompact = now.toISOString().slice(0, 10).replace(/-/g, '');
  const shortCode = params.targetId.slice(-6).toUpperCase();
  const receiptNumber = `HRD-REC-${dateCompact}-${shortCode}`;
  const storageKey = `receipts/${params.targetType}-${params.targetId}.pdf`;

  let donorName = 'Contributor';
  let donorTypeLabel = 'Individual Donor';
  let communityName: string | null = null;
  let institutionName = 'Verified Institution';
  let institutionAddress: string | null = null;
  let institutionRepName: string | null = null;
  let itemName = 'Contribution';
  let needTitle: string | null = null;
  let quantity = 1;
  let unit = 'units';
  let contributionDate = now.toISOString().slice(0, 10);
  let donorDeclarationText: string | null =
    params.coord.deliveryVerification?.travelAcknowledgementText ?? null;

  if (params.targetType === 'donation') {
    const donation = await Donation.findById(params.targetId).lean();
    if (!donation) return null;
    donorName = donation.actualDonorName || donation.donorName || 'Donor';
    donorTypeLabel =
      donation.sourceType === 'COMMUNITY'
        ? 'Community Group'
        : donation.sourceType === 'RESTAURANT'
          ? 'Restaurant Partner'
          : 'Individual Donor';
    communityName = donation.communityName ?? null;
    institutionName = donation.institutionName || 'Verified Institution';
    institutionAddress = donation.institutionAddress ?? null;
    itemName = donation.itemName || donation.needTitle || 'Donation';
    needTitle = donation.needTitle ?? null;
    quantity = donation.receivedQuantity ?? donation.quantity;
    unit = donation.unit || 'units';
    contributionDate = donation.createdAt
      ? new Date(donation.createdAt).toISOString().slice(0, 10)
      : contributionDate;

    if (donation.institutionId) {
      const inst = (await Institution.findById(donation.institutionId)
        .select('representativeProfile.fullName address')
        .lean()) as {
        representativeProfile?: { fullName?: string };
      } | null;
      institutionRepName = inst?.representativeProfile?.fullName ?? null;
    }
  } else {
    const offer = await FoodOffer.findById(params.targetId).lean();
    if (!offer) return null;
    donorName = offer.restaurantName || 'Restaurant Partner';
    donorTypeLabel = 'Restaurant Partner';
    institutionName = offer.acceptedInstitutionName || 'Verified Institution';
    itemName = offer.itemName || 'Surplus Food Offer';
    quantity = offer.acceptedQuantity ?? offer.quantity;
    unit = offer.unit || 'units';
    contributionDate = offer.createdAt
      ? new Date(offer.createdAt).toISOString().slice(0, 10)
      : contributionDate;
  }

  const confirmedSchedule = params.coord.confirmedDetails
    ? `${params.coord.confirmedDetails.scheduledDate} Â· ${params.coord.confirmedDetails.scheduledTimeSlot}`
    : null;
  const verif = params.coord.deliveryVerification;

  const pdfBuffer = await generateDonationReceiptPdf({
    receiptNumber,
    contributionId: params.targetId,
    donorName,
    donorTypeLabel,
    communityName,
    institutionName,
    institutionAddress,
    institutionRepName,
    itemName,
    needTitle,
    quantity,
    unit,
    contributionDate,
    confirmedSchedule,
    completedAt: new Date(params.coord.completedAt ?? now).toISOString(),
    deliveryMethodLabel:
      params.fulfillmentMethod === 'INSTITUTION_PICKUP'
        ? 'Institution / Volunteer Pickup'
        : 'Donor Drops Off at Institution',
    finalStatusLabel: 'Completed & Verified',
    donorDeclarationText,
    donorConfirmedAt: verif?.travelConfirmedAt
      ? new Date(verif.travelConfirmedAt).toISOString()
      : null,
    institutionAcknowledgementText: verif?.finalAcknowledgementText ?? null,
    institutionConfirmedAt: verif?.finalAcknowledgementAt
      ? new Date(verif.finalAcknowledgementAt).toISOString()
      : null,
    otpVerifiedAt: verif?.otpVerifiedAt
      ? new Date(verif.otpVerifiedAt).toISOString()
      : null,
  });

  const stored = await savePrivateBinary({
    buffer: pdfBuffer,
    storageKey,
    originalFileName: `${receiptNumber}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: pdfBuffer.length,
    entityType: 'DONATION_RECEIPT',
    category: 'DIGITAL_RECEIPT',
  });

  const metadata: IDigitalReceiptMetadata = {
    receiptNumber,
    storageKey: stored.storageKey,
    storageDriver: stored.storageDriver,
    gridFsFileId: stored.gridFsFileId ?? null,
    mimeType: 'application/pdf',
    sizeBytes: pdfBuffer.length,
    generatedAt: now,
  };

  if (params.targetType === 'donation') {
    await Donation.updateOne(
      { _id: params.targetId, 'pickupCoordination.digitalReceipt': null },
      { $set: { 'pickupCoordination.digitalReceipt': metadata } }
    );
  } else {
    await FoodOffer.updateOne(
      { _id: params.targetId, 'pickupCoordination.digitalReceipt': null },
      { $set: { 'pickupCoordination.digitalReceipt': metadata } }
    );
  }

  return metadata;
}

export async function requestDeliveryVerificationOtp(params: {
  targetType: PickupTargetType;
  targetId: string;
  userId: string;
}): Promise<SafePickupCoordinationDto> {
  const ctx = await loadParticipantContext(
    params.targetType,
    params.targetId,
    params.userId
  );

  if (!ctx.allowsStageAdvance) {
    throw new AppError(
      `Cannot request handover OTP when status is ${ctx.recordStatus}`,
      409,
      'INVALID_PICKUP_TRANSITION'
    );
  }

  const coord = ctx.coordination;
  const isInstitutionPickup = ctx.fulfillmentMethod === 'INSTITUTION_PICKUP';

  if (!isInstitutionPickup) {
    if (ctx.actorRole !== 'INSTITUTION') {
      throw new AppError(
        'Only the receiving institution can request the delivery OTP',
        403,
        'FORBIDDEN_DELIVERY_ACTION'
      );
    }
    if (coord.status !== 'OUT_FOR_DELIVERY') {
      throw new AppError(
        'Donor must mark On the Way before requesting Delivery OTP',
        409,
        'OUT_FOR_DELIVERY_REQUIRED'
      );
    }
  } else {
    if (ctx.actorRole === 'INSTITUTION') {
      throw new AppError(
        'Only the contributing donor or restaurant can request the pickup OTP',
        403,
        'FORBIDDEN_DELIVERY_ACTION'
      );
    }
    if (
      coord.status !== 'PICKUP_INITIATED' &&
      coord.status !== 'PICKUP_IN_PROGRESS'
    ) {
      throw new AppError(
        'Institution must mark On the Way (Initiate Pickup) before requesting Pickup OTP',
        409,
        'PICKUP_INITIATION_REQUIRED'
      );
    }
  }

  const now = new Date();
  const prevVerif = coord.deliveryVerification ?? {};
  if (
    prevVerif.otpResendAvailableAt &&
    now.getTime() < new Date(prevVerif.otpResendAvailableAt).getTime()
  ) {
    const waitSec = Math.ceil(
      (new Date(prevVerif.otpResendAvailableAt).getTime() - now.getTime()) / 1000
    );
    throw new AppError(
      `Please wait ${waitSec} seconds before requesting another OTP`,
      429,
      'OTP_RESEND_COOLDOWN'
    );
  }

  const windowStart = prevVerif.otpSendWindowStart
    ? new Date(prevVerif.otpSendWindowStart)
    : now;
  const withinWindow =
    now.getTime() - windowStart.getTime() < DELIVERY_OTP_SEND_WINDOW_MS;
  const currentSendCount = withinWindow ? prevVerif.otpSendCount ?? 0 : 0;
  if (currentSendCount >= DELIVERY_OTP_MAX_SENDS_PER_WINDOW) {
    throw new AppError(
      'Too many OTP requests for this contribution. Please wait before trying again.',
      429,
      'OTP_RATE_LIMITED'
    );
  }

  const recipientRole: PickupParticipantRole = !isInstitutionPickup
    ? ctx.targetType === 'food-offer'
      ? 'RESTAURANT'
      : 'DONOR'
    : 'INSTITUTION';
  const recipient = await resolveOtpRecipientEmail({
    recipientRole,
    contributorUserId: ctx.contributorUserId,
    institutionId: ctx.institutionId,
  });

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashDeliveryOtp(ctx.targetType, ctx.targetId, otp);
  const expiresAt = new Date(now.getTime() + DELIVERY_OTP_TTL_MS);
  const resendAvailableAt = new Date(now.getTime() + DELIVERY_OTP_RESEND_COOLDOWN_MS);

  const nextVerification: IDeliveryVerification = {
    ...prevVerif,
    otpStatus: 'SENT',
    otpHash,
    otpRequestedByUserId: new Types.ObjectId(params.userId),
    otpRequestedByRole: ctx.actorRole,
    otpRecipientRole: recipientRole,
    otpRequestedAt: now,
    otpExpiresAt: expiresAt,
    otpResendAvailableAt: resendAvailableAt,
    otpSendCount: currentSendCount + 1,
    otpSendWindowStart: withinWindow ? windowStart : now,
    otpAttemptCount: 0,
  };

  const nextCoord: IPickupCoordination = {
    ...coord,
    deliveryVerification: nextVerification,
  };

  await ctx.saveCoordination(nextCoord, {}, undefined, coord.status);

  const actionLabel = !isInstitutionPickup ? 'Delivery' : 'Pickup';
  await emailDeliveryStore.sendEmail({
    to: recipient.email,
    subject: `HRIDAYA ${actionLabel} Verification OTP â€” ${ctx.recordTitle}`,
    text: `Hello ${recipient.name},\n\nYour single-use HRIDAYA ${actionLabel.toLowerCase()} verification OTP for "${ctx.recordTitle}" (Contribution ID: ${ctx.targetId}) is: ${otp}\n\nThis code expires in 10 minutes. Share it only during physical handover.\n\nâ€” HRIDAYA â€” A Little From You`,
    html: `<div style="font-family:sans-serif;color:#2B1A12;"><h2 style="color:#3A2016;">HRIDAYA â€” ${actionLabel} Verification</h2><p>Hello ${recipient.name},</p><p>Your single-use verification OTP for <strong>${ctx.recordTitle}</strong> is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px;color:#B85F38;">${otp}</p><p>This code expires in 10 minutes. Share it only during physical handover.</p></div>`,
  });

  if (recipientRole !== 'INSTITUTION') {
    await createNotificationSafe({
      recipientUserId: ctx.contributorUserId,
      eventKey: `pickup-otp-req-${ctx.targetType}-${ctx.targetId}-${currentSendCount + 1}`,
      eventType: 'PICKUP_STAGE_UPDATED',
      toastType: 'INFO',
      title: 'Delivery OTP requested',
      message: `A verification OTP has been sent to your registered email for ${ctx.recordTitle}.`,
      relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
      relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
      destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, recipientRole),
    });
  } else if (ctx.institutionId) {
    await notifyInstitutionRepresentatives(ctx.institutionId, (uid) => ({
      eventKey: `pickup-otp-req-${ctx.targetType}-${ctx.targetId}-${currentSendCount + 1}-${uid}`,
      eventType: 'PICKUP_STAGE_UPDATED',
      toastType: 'INFO',
      title: 'Pickup OTP requested',
      message: `A pickup verification OTP has been sent to your institution's registered email for ${ctx.recordTitle}.`,
      relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
      relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
      destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, 'INSTITUTION'),
    }));
  }

  return serializePickupCoordination(
    ctx.targetType,
    ctx.targetId,
    ctx.recordStatus,
    nextCoord,
    ctx.fulfillmentMethod
  );
}

export async function verifyDeliveryOtpAndComplete(params: {
  targetType: PickupTargetType;
  targetId: string;
  userId: string;
  otp: string;
  acknowledgementConfirmed: boolean;
}): Promise<SafePickupCoordinationDto> {
  if (params.acknowledgementConfirmed !== true) {
    throw new AppError(
      'You must select the mandatory acknowledgement checkbox before confirming handover.',
      400,
      'ACKNOWLEDGEMENT_REQUIRED'
    );
  }

  const ctx = await loadParticipantContext(
    params.targetType,
    params.targetId,
    params.userId
  );

  if (!ctx.allowsStageAdvance) {
    throw new AppError(
      `Cannot verify handover when status is ${ctx.recordStatus}`,
      409,
      'INVALID_PICKUP_TRANSITION'
    );
  }

  const coord = ctx.coordination;
  const isInstitutionPickup = ctx.fulfillmentMethod === 'INSTITUTION_PICKUP';

  if (!isInstitutionPickup) {
    if (ctx.actorRole !== 'INSTITUTION') {
      throw new AppError(
        'Only the receiving institution can verify the delivery OTP',
        403,
        'FORBIDDEN_DELIVERY_ACTION'
      );
    }
    if (coord.status !== 'OUT_FOR_DELIVERY') {
      throw new AppError(
        'Donor must mark On the Way before verifying Delivery OTP',
        409,
        'OUT_FOR_DELIVERY_REQUIRED'
      );
    }
  } else {
    if (ctx.actorRole === 'INSTITUTION') {
      throw new AppError(
        'Only the contributing donor or restaurant can verify the pickup OTP',
        403,
        'FORBIDDEN_DELIVERY_ACTION'
      );
    }
    if (
      coord.status !== 'PICKUP_INITIATED' &&
      coord.status !== 'PICKUP_IN_PROGRESS'
    ) {
      throw new AppError(
        'Institution must mark On the Way before verifying Pickup OTP',
        409,
        'PICKUP_INITIATION_REQUIRED'
      );
    }
  }

  const verif = coord.deliveryVerification;
  const storedOtpHash = await resolveTargetOtpHash(ctx.targetType, ctx.targetId);
  if (!verif || verif.otpStatus !== 'SENT' || !storedOtpHash) {
    throw new AppError(
      'No active verification OTP found. Please request a new OTP.',
      400,
      'OTP_NOT_REQUESTED'
    );
  }

  const now = new Date();
  if (verif.otpExpiresAt && now.getTime() > new Date(verif.otpExpiresAt).getTime()) {
    await ctx.saveCoordination(
      {
        ...coord,
        deliveryVerification: {
          ...verif,
          otpStatus: 'EXPIRED',
          otpHash: null,
        },
      },
      {},
      undefined,
      coord.status
    );
    throw new AppError(
      'Verification OTP has expired. Please request a new OTP.',
      400,
      'OTP_EXPIRED'
    );
  }

  const attempts = verif.otpAttemptCount ?? 0;
  if (attempts >= DELIVERY_OTP_MAX_ATTEMPTS) {
    throw new AppError(
      'Maximum OTP verification attempts exceeded. Please request a new OTP.',
      429,
      'OTP_MAX_ATTEMPTS'
    );
  }

  const candidateHash = hashDeliveryOtp(ctx.targetType, ctx.targetId, params.otp);
  if (!deliveryHashesEqual(candidateHash, storedOtpHash)) {
    const nextAttempts = attempts + 1;
    const lockedOut = nextAttempts >= DELIVERY_OTP_MAX_ATTEMPTS;
    await ctx.saveCoordination(
      {
        ...coord,
        deliveryVerification: {
          ...verif,
          otpHash: lockedOut ? null : storedOtpHash,
          otpAttemptCount: nextAttempts,
          ...(lockedOut ? { otpStatus: 'EXPIRED' } : {}),
        },
      },
      {},
      undefined,
      coord.status
    );
    throw new AppError(
      lockedOut
        ? 'Too many incorrect OTP attempts. Please request a new OTP.'
        : 'Incorrect verification OTP. Please check and try again.',
      lockedOut ? 429 : 400,
      lockedOut ? 'OTP_MAX_ATTEMPTS' : 'INVALID_OTP'
    );
  }

  const ackText = !isInstitutionPickup
    ? WORKFLOW_A_INST_ACK_TEXT
    : WORKFLOW_B_DONOR_ACK_TEXT;

  const verifiedCoord: IPickupCoordination = {
    ...coord,
    status: 'COMPLETED',
    pickedUpAt: coord.pickedUpAt ?? now,
    deliveredAt: now,
    completedAt: now,
    deliveryVerification: {
      ...verif,
      otpStatus: 'VERIFIED',
      otpHash: null,
      otpVerifiedAt: now,
      otpVerifiedByUserId: new Types.ObjectId(params.userId),
      otpVerifiedByRole: ctx.actorRole,
      finalAcknowledgementByUserId: new Types.ObjectId(params.userId),
      finalAcknowledgementByRole: ctx.actorRole,
      finalAcknowledgementAt: now,
      finalAcknowledgementText: ackText,
    },
  };

  // Atomically claim & persist OTP verification + COMPLETED state before receipt settlement
  await ctx.saveCoordination(verifiedCoord, {}, undefined, coord.status);
  const completedRecordStatus = await ctx.completeContribution(now);

  try {
    const receiptMeta = await ensureDigitalReceiptForTarget({
      targetType: ctx.targetType,
      targetId: ctx.targetId,
      coord: verifiedCoord,
      fulfillmentMethod: ctx.fulfillmentMethod,
    });
    if (receiptMeta) {
      verifiedCoord.digitalReceipt = receiptMeta;
      const contribRole: PickupParticipantRole =
        ctx.targetType === 'food-offer' ? 'RESTAURANT' : 'DONOR';
      await createNotificationSafe({
        recipientUserId: ctx.contributorUserId,
        eventKey: `receipt-ready-${ctx.targetType}-${ctx.targetId}-${ctx.contributorUserId}`,
        eventType: 'RECEIPT_CONFIRMED',
        toastType: 'SUCCESS',
        title: 'Digital donation receipt ready',
        message: `Digital receipt ${receiptMeta.receiptNumber} for ${ctx.recordTitle} is ready to download.`,
        relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
        relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
        destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, contribRole),
      });
      if (ctx.institutionId) {
        await notifyInstitutionRepresentatives(ctx.institutionId, (uid) => ({
          eventKey: `receipt-ready-${ctx.targetType}-${ctx.targetId}-${uid}`,
          eventType: 'RECEIPT_CONFIRMED',
          toastType: 'SUCCESS',
          title: 'Digital donation receipt ready',
          message: `Digital receipt ${receiptMeta.receiptNumber} for ${ctx.recordTitle} is ready to download.`,
          relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
          relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
          destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, 'INSTITUTION'),
        }));
      }
    }
  } catch (err) {
    console.warn('[PickupCoordination] Digital receipt generation failed non-fatally:', err);
  }

  return serializePickupCoordination(
    ctx.targetType,
    ctx.targetId,
    completedRecordStatus,
    verifiedCoord,
    ctx.fulfillmentMethod
  );
}

export async function streamDeliveryReceiptPdf(params: {
  targetType: PickupTargetType;
  targetId: string;
  userId: string;
  role: UserRole;
  res: Response;
}): Promise<void> {
  if (!Types.ObjectId.isValid(params.targetId)) {
    throw new AppError('Invalid target identifier', 400);
  }

  let coord: IPickupCoordination | null = null;
  let recordStatus = '';
  let fulfillmentMethod: CanonicalFulfillmentMethod = 'SELF_DELIVERY';

  if (params.targetType === 'donation') {
    const donation = await Donation.findById(params.targetId).lean();
    if (!donation) throw new AppError('Contribution not found', 404);
    const isAdmin = params.role === 'ADMIN';
    const isDonorOwner = String(donation.donorId) === params.userId;
    const isInstOwner =
      !isAdmin &&
      !isDonorOwner &&
      (await resolveInstitutionActorCheck(params.userId, donation.institutionId));
    if (!isAdmin && !isDonorOwner && !isInstOwner) {
      throw new AppError(
        'You do not have permission to download this digital receipt',
        403
      );
    }
    coord = donation.pickupCoordination ?? null;
    recordStatus = donation.status;
    fulfillmentMethod = resolveCanonicalFulfillmentMethod({
      targetType: 'donation',
      preferredDeliveryMethod: donation.preferredDeliveryMethod,
      method: donation.method,
      confirmedMethod: coord?.confirmedDetails?.method,
    });
  } else {
    const offer = await FoodOffer.findById(params.targetId).lean();
    if (!offer) throw new AppError('Food offer not found', 404);
    const isAdmin = params.role === 'ADMIN';
    const isRestOwner = String(offer.restaurantUserId) === params.userId;
    const isInstOwner =
      !isAdmin &&
      !isRestOwner &&
      (await resolveInstitutionActorCheck(
        params.userId,
        offer.acceptedInstitutionId ?? offer.targetInstitutionId
      ));
    if (!isAdmin && !isRestOwner && !isInstOwner) {
      throw new AppError(
        'You do not have permission to download this digital receipt',
        403
      );
    }
    coord = offer.pickupCoordination ?? null;
    recordStatus = offer.offerStatus;
    fulfillmentMethod = resolveCanonicalFulfillmentMethod({
      targetType: 'food-offer',
      preferredDeliveryMethod: offer.preferredDeliveryMethod,
      method: offer.pickupDetails?.method,
      confirmedMethod: coord?.confirmedDetails?.method,
    });
  }

  const isCompleted =
    coord?.status === 'COMPLETED' ||
    recordStatus === 'RECEIPT_CONFIRMED' ||
    recordStatus === 'RECEIVED' ||
    recordStatus === 'COMPLETED';
  if (!isCompleted || !coord) {
    throw new AppError(
      'Digital receipt is only available after mutual handover verification and completion',
      409,
      'RECEIPT_NOT_AVAILABLE'
    );
  }

  let receiptMeta = coord.digitalReceipt ?? null;
  if (!receiptMeta?.storageKey) {
    receiptMeta = await ensureDigitalReceiptForTarget({
      targetType: params.targetType,
      targetId: params.targetId,
      coord,
      fulfillmentMethod,
    });
  }
  if (!receiptMeta?.storageKey) {
    throw new AppError('Digital receipt could not be generated', 500);
  }

  const resolved = await openPrivateBinaryForDelivery({
    gridFsFileId: receiptMeta.gridFsFileId ?? null,
    storageKey: receiptMeta.storageKey,
    originalFileName: `${receiptMeta.receiptNumber}.pdf`,
  });

  sendPrivateBinaryResponse(params.res, {
    binary: resolved,
    mimeType: 'application/pdf',
    fileName: `${receiptMeta.receiptNumber}.pdf`,
  });
}
