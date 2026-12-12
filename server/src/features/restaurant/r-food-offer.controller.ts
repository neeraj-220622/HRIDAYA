import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { getFoodEligibilityConfig } from './r-food-eligibility.service';
import {
  acceptFoodOfferByInstitution,
  cancelFoodOfferByInstitution,
  cancelRestaurantFoodOffer,
  confirmFoodOfferReceiptByInstitution,
  coordinateFoodOfferDeliveryByRestaurant,
  coordinateFoodOfferPickupByInstitution,
  createFoodOffer,
  getFoodOfferDetailForActor,
  getFoodOfferPhotoForActor,
  listFoodOffersForInstitution,
  listMatchingVerifiedNeedsForRestaurant,
  listRestaurantOwnFoodOffers,
  publishRestaurantDraftOffer,
  rejectFoodOfferByInstitution,
  submitOfferAgainstInstitutionNeed,
  updateRestaurantFoodOffer,
} from './r-food-offer.service';
import { removeFoodOfferPhotoFile } from './r-food-offer-upload';
import {
  acceptFoodOfferSchema,
  cancelFoodOfferSchema,
  confirmFoodOfferReceiptSchema,
  createFoodOfferSchema,
  foodOfferDeliverySchema,
  rejectFoodOfferSchema,
  submitOfferToNeedSchema,
  updateFoodOfferSchema,
} from './r-food-offer.validator';

function readOfferIdParam(req: Request): string {
  const raw = req.params.offerId;
  return Array.isArray(raw) ? raw[0] ?? '' : raw ?? '';
}

export const createFoodOfferController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      await removeFoodOfferPhotoFile(req.uploadedFoodOfferPhoto?.storageKey);
      throw new AppError('Authentication required.', 401);
    }

    try {
      const input = createFoodOfferSchema.parse(req.body);
      const idempotencyKeyHeader =
        typeof req.headers['idempotency-key'] === 'string'
          ? req.headers['idempotency-key']
          : undefined;

      const { offer, deduplicated } = await createFoodOffer({
        userId: req.user.id,
        input,
        idempotencyKeyHeader,
        uploadedPhoto: req.uploadedFoodOfferPhoto,
      });

      res.status(deduplicated ? 200 : 201).json({
        success: true,
        message: deduplicated
          ? 'Duplicate submission prevented; returning existing food offer.'
          : offer.offerStatus === 'DRAFT'
            ? 'Food offer draft recorded.'
            : 'Surplus food offer published.',
        data: {
          offer,
          deduplicated,
          eligibilityConfig: getFoodEligibilityConfig(),
        },
      });
    } catch (error) {
      await removeFoodOfferPhotoFile(req.uploadedFoodOfferPhoto?.storageKey);
      throw error;
    }
  }
);

export const listMyFoodOffersController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const offers = await listRestaurantOwnFoodOffers(req.user.id);
    res.status(200).json({
      success: true,
      data: {
        offers,
        eligibilityConfig: getFoodEligibilityConfig(),
      },
    });
  }
);

export const getFoodOfferDetailController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const offer = await getFoodOfferDetailForActor({
      userId: req.user.id,
      role: req.user.role,
      offerId: readOfferIdParam(req),
    });
    res.status(200).json({
      success: true,
      data: { offer },
    });
  }
);

export const getFoodOfferPhotoController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const { buffer, mimeType, fileName } = await getFoodOfferPhotoForActor({
      userId: req.user.id,
      role: req.user.role,
      offerId: readOfferIdParam(req),
    });
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${fileName.replace(/"/g, '')}"`);
    res.status(200).send(buffer);
  }
);

export const updateFoodOfferController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const input = updateFoodOfferSchema.parse(req.body);
    const offer = await updateRestaurantFoodOffer({
      userId: req.user.id,
      offerId: readOfferIdParam(req),
      input,
    });
    res.status(200).json({
      success: true,
      message: 'Food offer updated.',
      data: { offer },
    });
  }
);

export const publishFoodOfferController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const offer = await publishRestaurantDraftOffer(req.user.id, readOfferIdParam(req));
    res.status(200).json({
      success: true,
      message: 'Food offer verified eligible and published.',
      data: { offer },
    });
  }
);

export const cancelFoodOfferController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const body = cancelFoodOfferSchema.parse(req.body ?? {});
    const offer = await cancelRestaurantFoodOffer({
      userId: req.user.id,
      offerId: readOfferIdParam(req),
      reason: body.reason,
    });
    res.status(200).json({
      success: true,
      message: 'Food offer cancelled.',
      data: { offer },
    });
  }
);

export const listMatchingNeedsController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const rawOfferId = readOfferIdParam(req);
    const data = await listMatchingVerifiedNeedsForRestaurant({
      userId: req.user.id,
      offerId: rawOfferId || undefined,
    });
    res.status(200).json({
      success: true,
      data,
    });
  }
);

export const submitOfferToNeedController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const input = submitOfferToNeedSchema.parse(req.body);
    const offer = await submitOfferAgainstInstitutionNeed({
      userId: req.user.id,
      offerId: readOfferIdParam(req),
      targetNeedId: input.targetNeedId,
      targetNeedItemId: input.targetNeedItemId,
      targetInstitutionId: input.targetInstitutionId,
    });
    res.status(200).json({
      success: true,
      message: 'Food offer submitted against verified institution need.',
      data: { offer },
    });
  }
);

export const coordinateFoodOfferDeliveryRestaurantController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const input = foodOfferDeliverySchema.parse(req.body);
    const offer = await coordinateFoodOfferDeliveryByRestaurant({
      userId: req.user.id,
      offerId: readOfferIdParam(req),
      method: input.method,
      scheduledDate: input.scheduledDate,
      scheduledTimeSlot: input.scheduledTimeSlot,
      notes: input.notes,
    });
    res.status(200).json({
      success: true,
      message: 'Food offer delivery schedule saved.',
      data: { offer },
    });
  }
);

export const listInstitutionFoodOffersController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const result = await listFoodOffersForInstitution(req.user.id);
    res.status(200).json({
      success: true,
      data: result,
    });
  }
);

export const acceptFoodOfferInstitutionController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const body = acceptFoodOfferSchema.parse(req.body ?? {});
    const offer = await acceptFoodOfferByInstitution({
      userId: req.user.id,
      offerId: readOfferIdParam(req),
      acceptedQuantity: body.acceptedQuantity,
    });
    res.status(200).json({
      success: true,
      message: 'Surplus food offer accepted and reserved for your institution.',
      data: { offer },
    });
  }
);

export const rejectFoodOfferInstitutionController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const body = rejectFoodOfferSchema.parse(req.body);
    const offer = await rejectFoodOfferByInstitution({
      userId: req.user.id,
      offerId: readOfferIdParam(req),
      rejectionReason: body.rejectionReason,
    });
    res.status(200).json({
      success: true,
      message: 'Surplus food offer declined.',
      data: { offer },
    });
  }
);

export const coordinateFoodOfferPickupInstitutionController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const input = foodOfferDeliverySchema.parse(req.body);
    const offer = await coordinateFoodOfferPickupByInstitution({
      userId: req.user.id,
      offerId: readOfferIdParam(req),
      method: input.method,
      scheduledDate: input.scheduledDate,
      scheduledTimeSlot: input.scheduledTimeSlot,
      notes: input.notes,
    });
    res.status(200).json({
      success: true,
      message: 'Pickup schedule coordinated.',
      data: { offer },
    });
  }
);

export const confirmFoodOfferReceiptInstitutionController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const input = confirmFoodOfferReceiptSchema.parse(req.body);
    const offer = await confirmFoodOfferReceiptByInstitution({
      userId: req.user.id,
      offerId: readOfferIdParam(req),
      receivedQuantity: input.receivedQuantity,
      receiptNotes: input.receiptNotes,
    });
    res.status(200).json({
      success: true,
      message: 'Food receipt confirmed.',
      data: { offer },
    });
  }
);

export const cancelFoodOfferInstitutionController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required.', 401);
    const offer = await cancelFoodOfferByInstitution({
      userId: req.user.id,
      offerId: readOfferIdParam(req),
    });
    res.status(200).json({ success: true, message: 'Food offer cancelled.', data: { offer } });
  }
);
