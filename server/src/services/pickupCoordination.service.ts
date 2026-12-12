import { Types } from 'mongoose';
import { AppError } from '../middleware/error.middleware';
import {
  createNotificationSafe,
  notifyInstitutionRepresentatives,
} from '../features/notifications/notification.service';
import { FoodOffer } from '../features/restaurant/r-food-offer.model';
import { Donation } from '../models/donation.model';
import { Institution } from '../models/institution.model';
import type {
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
        const { confirmContributionReceipt } = await import(
          '../features/institution/i-contribution.service'
        );
        const res = await confirmContributionReceipt(userId, String(donation._id), {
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
      const { confirmFoodOfferReceiptByInstitution } = await import(
        '../features/restaurant/r-food-offer.service'
      );
      const res = await confirmFoodOfferReceiptByInstitution({
        userId,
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
    ? 'Pickup details updated — confirmation needed'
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
