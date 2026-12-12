import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import '../../types/auth.types';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  acceptInstitutionContribution,
  cancelInstitutionContribution,
  confirmContributionReceipt,
  getInstitutionContributionById,
  getInstitutionContributionPhoto,
  getInstitutionHistory,
  getInstitutionRequestHistory,
  listInstitutionContributions,
  recordContributionDelivery,
  rejectInstitutionContribution,
} from './i-contribution.service';
import {
  contributionIdParamSchema,
  parseConfirmReceiptInput,
  parseListContributionsQuery,
  parseRecordDeliveryInput,
  parseRejectContributionInput,
} from './i-contribution.validator';

export const listContributionsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const filter = parseListContributionsQuery(req.query);
    const result = await listInstitutionContributions(req.user.id, filter);

    res.status(200).json({
      success: true,
      message: 'Incoming contributions fetched successfully',
      data: result,
    });
  }
);

export const getContributionDetailHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const contributionId = contributionIdParamSchema.parse(req.params.contributionId);
    const detail = await getInstitutionContributionById(req.user.id, contributionId);

    res.status(200).json({
      success: true,
      message: 'Contribution details fetched successfully',
      data: detail,
    });
  }
);

export const acceptContributionHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const contributionId = contributionIdParamSchema.parse(req.params.contributionId);
    const detail = await acceptInstitutionContribution(req.user.id, contributionId);

    res.status(200).json({
      success: true,
      message:
        detail.contribution.donationKind === 'DIRECT_OFFER'
          ? 'Direct donation offer accepted successfully'
          : 'Contribution accepted and capacity reserved successfully',
      data: detail,
    });
  }
);

export const cancelContributionHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const contributionId = contributionIdParamSchema.parse(req.params.contributionId);
    const detail = await cancelInstitutionContribution(req.user.id, contributionId);
    res.status(200).json({
      success: true,
      message: 'Contribution cancelled successfully',
      data: detail,
    });
  }
);

export const rejectContributionHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const contributionId = contributionIdParamSchema.parse(req.params.contributionId);
    const input = parseRejectContributionInput(req.body);
    const detail = await rejectInstitutionContribution(
      req.user.id,
      contributionId,
      input
    );

    res.status(200).json({
      success: true,
      message: 'Contribution rejected with reason recorded',
      data: detail,
    });
  }
);

export const recordDeliveryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const contributionId = contributionIdParamSchema.parse(req.params.contributionId);
    const input = parseRecordDeliveryInput(req.body);
    const detail = await recordContributionDelivery(
      req.user.id,
      contributionId,
      input
    );

    res.status(200).json({
      success: true,
      message: 'Contribution delivery recorded successfully',
      data: detail,
    });
  }
);

export const confirmReceiptHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const contributionId = contributionIdParamSchema.parse(req.params.contributionId);
    const input = parseConfirmReceiptInput(req.body);
    const detail = await confirmContributionReceipt(
      req.user.id,
      contributionId,
      input
    );

    res.status(200).json({
      success: true,
      message: 'Contribution receipt confirmed and requirement quantities updated',
      data: detail,
    });
  }
);

export const getInstitutionHistoryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const history = await getInstitutionHistory(req.user.id);

    res.status(200).json({
      success: true,
      message: 'Institution history fetched successfully',
      data: history,
    });
  }
);

export const getInstitutionRequestHistoryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const requestHistory = await getInstitutionRequestHistory(
      req.user.id,
      String(req.params.needId ?? '')
    );

    res.status(200).json({
      success: true,
      message: 'Request history fetched successfully',
      data: { requestHistory },
    });
  }
);

export const getContributionPhotoHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const contributionId = contributionIdParamSchema.parse(req.params.contributionId);
    const { buffer, mimeType, originalName } =
      await getInstitutionContributionPhoto(req.user.id, contributionId);

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${originalName}"`);
    res.status(200).send(buffer);
  }
);
