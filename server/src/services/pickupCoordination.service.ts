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
export type PickupHandoverStage = 'PICKUP_IN_PROGRESS' | 'PICKED_UP' | 'DELIVERED';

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
  raw?: IPickupCoordination | null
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

  return {
    targetType,
    targetId,
    recordStatus,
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
    expectedVersion?: number
  ) => Promise<void>;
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
      'PICKUP_IN_PROGRESS',
      'PICKED_UP',
      'DELIVERED',
      'COMPLETED',
    ].includes(currentCoord.status);
    const allowedForScheduling =
      !handoverLocked &&
      ['ACCEPTED', 'PICKUP_ARRANGED', 'IN_TRANSIT'].includes(donation.status);
    const allowedForStage = ['ACCEPTED', 'PICKUP_ARRANGED', 'IN_TRANSIT'].includes(
      donation.status
    );

    return {
      targetType: 'donation',
      targetId: String(donation._id),
      actorRole,
      contributorUserId: String(donation.donorId),
      institutionId: donation.institutionId,
      recordTitle: donation.itemName || donation.needTitle,
      recordStatus: donation.status,
      allowsScheduling: allowedForScheduling,
      allowsStageAdvance: allowedForStage,
      coordination: currentCoord,
      saveCoordination: async (nextCoord, legacy, expectedVersion) => {
        const filter: Record<string, unknown> = { _id: donation._id };
        if (expectedVersion !== undefined) {
          filter['pickupCoordination.currentVersion'] = expectedVersion;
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

  return {
    targetType: 'food-offer',
    targetId: String(offer._id),
    actorRole,
    contributorUserId: String(offer.restaurantUserId),
    institutionId: offer.acceptedInstitutionId,
    recordTitle: offer.itemName,
    recordStatus: offer.offerStatus,
    allowsScheduling: allowedForScheduling,
    allowsStageAdvance: allowedForStage,
    coordination: currentCoord,
    saveCoordination: async (nextCoord, legacy, expectedVersion) => {
      const filter: Record<string, unknown> = { _id: offer._id };
      if (expectedVersion !== undefined) {
        filter['pickupCoordination.currentVersion'] = expectedVersion;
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
  return '/donor';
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
    ctx.coordination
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
    nextCoord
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
    nextCoord
  );
}

const VALID_STAGE_TRANSITIONS: Record<PickupHandoverStage, ReadonlySet<PickupCoordinationStatus>> = {
  PICKUP_IN_PROGRESS: new Set(['CONFIRMED', 'ACCEPTED']),
  PICKED_UP: new Set(['CONFIRMED', 'ACCEPTED', 'PICKUP_IN_PROGRESS']),
  DELIVERED: new Set(['CONFIRMED', 'ACCEPTED', 'PICKUP_IN_PROGRESS', 'PICKED_UP']),
};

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
      `Cannot update handover stage when status is ${ctx.recordStatus}`,
      409,
      'INVALID_PICKUP_TRANSITION'
    );
  }

  const coord = ctx.coordination;
  const allowedPrevious = VALID_STAGE_TRANSITIONS[params.stage];
  if (!allowedPrevious.has(coord.status)) {
    throw new AppError(
      `Mutual pickup confirmation is required before marking ${params.stage} (current coordination state: ${coord.status})`,
      409,
      'PICKUP_CONFIRMATION_REQUIRED'
    );
  }

  const now = new Date();
  const nextCoord: IPickupCoordination = {
    ...coord,
    status: params.stage,
    pickedUpAt:
      params.stage === 'PICKED_UP' || params.stage === 'DELIVERED'
        ? coord.pickedUpAt ?? now
        : coord.pickedUpAt ?? null,
    deliveredAt:
      params.stage === 'DELIVERED' ? now : coord.deliveredAt ?? null,
  };

  // Keep Donation.status separate from intermediate pickup coordination stages (never overwrite Donation.status with IN_TRANSIT).
  let nextRecordStatus: string | undefined;
  if (params.stage === 'DELIVERED') {
    nextRecordStatus = 'DELIVERED';
  } else if (
    ctx.targetType === 'food-offer' &&
    (params.stage === 'PICKUP_IN_PROGRESS' || params.stage === 'PICKED_UP')
  ) {
    nextRecordStatus = 'IN_TRANSIT';
  }

  await ctx.saveCoordination(nextCoord, {
    ...(nextRecordStatus ? { recordStatus: nextRecordStatus } : {}),
    ...(params.stage === 'DELIVERED' ? { deliveredAt: now } : {}),
  });

  if (params.stage === 'PICKED_UP') {
    if (ctx.actorRole !== 'INSTITUTION' && ctx.institutionId) {
      await notifyInstitutionRepresentatives(ctx.institutionId, (uid) => ({
        eventKey: `pickup-pickedup-${ctx.targetType}-${ctx.targetId}-${uid}`,
        eventType: 'PICKUP_UPDATED',
        toastType: 'INFO',
        title: 'Donation picked up',
        message: `${ctx.recordTitle} has been marked picked up and is on the way for delivery.`,
        relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
        relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
        destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, 'INSTITUTION'),
      }));
    } else if (ctx.actorRole === 'INSTITUTION') {
      const otherRole: PickupParticipantRole =
        ctx.targetType === 'food-offer' ? 'RESTAURANT' : 'DONOR';
      await createNotificationSafe({
        recipientUserId: ctx.contributorUserId,
        eventKey: `pickup-pickedup-${ctx.targetType}-${ctx.targetId}-${ctx.contributorUserId}`,
        eventType: 'PICKUP_UPDATED',
        toastType: 'INFO',
        title: 'Pickup completed',
        message: `${ctx.recordTitle} was picked up by the institution coordinator.`,
        relatedContributionId: ctx.targetType === 'donation' ? ctx.targetId : null,
        relatedOfferId: ctx.targetType === 'food-offer' ? ctx.targetId : null,
        destinationPath: getDestinationForParty(ctx.targetType, ctx.targetId, otherRole),
      });
    }
  }

  if (params.stage === 'DELIVERED' && ctx.institutionId) {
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
    nextRecordStatus ?? ctx.recordStatus,
    nextCoord
  );
}
