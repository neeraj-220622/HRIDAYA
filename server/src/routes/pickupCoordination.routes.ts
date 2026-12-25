import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import { AppError } from '../middleware/error.middleware';
import {
  advancePickupHandoverStage,
  getPickupCoordinationState,
  proposePickupSchedule,
  requestDeliveryVerificationOtp,
  respondToPickupProposal,
  streamDeliveryReceiptPdf,
  verifyDeliveryOtpAndComplete,
  type PickupTargetType,
} from '../services/pickupCoordination.service';
import { asyncHandler } from '../utils/asyncHandler';

const targetTypeSchema = z.enum(['donation', 'food-offer']);

const proposePickupSchema = z.object({
  method: z.enum(['DELIVER_BY_DONOR', 'INSTITUTION_PICKUP']),
  scheduledDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Scheduled date must be YYYY-MM-DD'),
  scheduledTimeSlot: z.string().trim().min(2).max(100),
  pickupLocation: z.string().trim().min(3).max(300),
  instructions: z.string().trim().max(500).optional(),
});

const respondPickupSchema = z.object({
  action: z.enum(['ACCEPT', 'REJECT']),
  proposalVersion: z.number().int().min(1),
  rejectionReason: z.string().trim().max(300).optional(),
});

const stageSchema = z.object({
  stage: z.enum([
    'PICKUP_INITIATED',
    'PICKUP_IN_PROGRESS',
    'PICKED_UP',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'COMPLETED',
  ]),
  travelConfirmed: z.boolean().optional(),
});

const verifyOtpSchema = z.object({
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code'),
  acknowledgementConfirmed: z.boolean(),
});

const router = Router();

router.get(
  '/:targetType/:targetId/receipt',
  authenticate,
  authorizeRoles(
    'DONOR',
    'COMMUNITY_REPRESENTATIVE',
    'RESTAURANT_REPRESENTATIVE',
    'INSTITUTION_REPRESENTATIVE',
    'ADMIN'
  ),
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const targetType = targetTypeSchema.parse(req.params.targetType) as PickupTargetType;
    const targetId = String(req.params.targetId ?? '');
    await streamDeliveryReceiptPdf({
      targetType,
      targetId,
      userId: req.user.id,
      role: req.user.role,
      res,
    });
  })
);

router.use(
  authenticate,
  authorizeRoles(
    'DONOR',
    'COMMUNITY_REPRESENTATIVE',
    'RESTAURANT_REPRESENTATIVE',
    'INSTITUTION_REPRESENTATIVE'
  )
);

router.get(
  '/:targetType/:targetId',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const targetType = targetTypeSchema.parse(req.params.targetType) as PickupTargetType;
    const targetId = String(req.params.targetId ?? '');
    const coordination = await getPickupCoordinationState({
      targetType,
      targetId,
      userId: req.user.id,
    });
    res.status(200).json({ success: true, data: { coordination } });
  })
);

router.post(
  '/:targetType/:targetId/propose',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const targetType = targetTypeSchema.parse(req.params.targetType) as PickupTargetType;
    const targetId = String(req.params.targetId ?? '');
    const input = proposePickupSchema.parse(req.body);
    const coordination = await proposePickupSchedule({
      targetType,
      targetId,
      userId: req.user.id,
      ...input,
    });
    res.status(200).json({
      success: true,
      message: 'Pickup schedule proposal sent to the other party',
      data: { coordination },
    });
  })
);

router.post(
  '/:targetType/:targetId/respond',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const targetType = targetTypeSchema.parse(req.params.targetType) as PickupTargetType;
    const targetId = String(req.params.targetId ?? '');
    const input = respondPickupSchema.parse(req.body);
    const coordination = await respondToPickupProposal({
      targetType,
      targetId,
      userId: req.user.id,
      ...input,
    });
    res.status(200).json({
      success: true,
      message:
        input.action === 'ACCEPT'
          ? 'Pickup schedule confirmed by both parties'
          : 'Pickup proposal declined',
      data: { coordination },
    });
  })
);

router.post(
  '/:targetType/:targetId/stage',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const targetType = targetTypeSchema.parse(req.params.targetType) as PickupTargetType;
    const targetId = String(req.params.targetId ?? '');
    const input = stageSchema.parse(req.body);
    const coordination = await advancePickupHandoverStage({
      targetType,
      targetId,
      userId: req.user.id,
      stage: input.stage,
      travelConfirmed: input.travelConfirmed,
    });
    res.status(200).json({
      success: true,
      message: `Handover updated to ${input.stage.replace(/_/g, ' ')}`,
      data: { coordination },
    });
  })
);

router.post(
  '/:targetType/:targetId/otp/request',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const targetType = targetTypeSchema.parse(req.params.targetType) as PickupTargetType;
    const targetId = String(req.params.targetId ?? '');
    const coordination = await requestDeliveryVerificationOtp({
      targetType,
      targetId,
      userId: req.user.id,
    });
    res.status(200).json({
      success: true,
      message: 'Verification OTP sent to the registered email of the participating party',
      data: { coordination },
    });
  })
);

router.post(
  '/:targetType/:targetId/otp/verify',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const targetType = targetTypeSchema.parse(req.params.targetType) as PickupTargetType;
    const targetId = String(req.params.targetId ?? '');
    const input = verifyOtpSchema.parse(req.body);
    const coordination = await verifyDeliveryOtpAndComplete({
      targetType,
      targetId,
      userId: req.user.id,
      otp: input.otp,
      acknowledgementConfirmed: input.acknowledgementConfirmed,
    });
    res.status(200).json({
      success: true,
      message: 'Handover verified and digital donation receipt generated',
      data: { coordination },
    });
  })
);

export default router;
