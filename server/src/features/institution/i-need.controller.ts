import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import '../../types/auth.types';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  closeInstitutionNeed,
  createInstitutionNeed,
  getInstitutionNeedById,
  listInstitutionNeeds,
  updateInstitutionNeed,
} from './i-need.service';
import {
  needIdParamSchema,
  parseCloseNeedInput,
  parseCreateNeedInput,
  parseListNeedsQuery,
  parseUpdateNeedInput,
} from './i-need.validator';

export const createNeedHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const input = parseCreateNeedInput(req.body);
    const need = await createInstitutionNeed(req.user.id, input);

    res.status(201).json({
      success: true,
      message: 'Institutional requirement created successfully',
      data: {
        need,
      },
    });
  }
);

export const listNeedsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const filter = parseListNeedsQuery(req.query);
    const result = await listInstitutionNeeds(req.user.id, filter);

    res.status(200).json({
      success: true,
      message: 'Institutional requirements fetched successfully',
      data: result,
    });
  }
);

export const getNeedDetailHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const needId = needIdParamSchema.parse(req.params.needId);
    const detail = await getInstitutionNeedById(req.user.id, needId);

    res.status(200).json({
      success: true,
      message: 'Institutional requirement details fetched successfully',
      data: detail,
    });
  }
);

export const updateNeedHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const needId = needIdParamSchema.parse(req.params.needId);
    const input = parseUpdateNeedInput(req.body);
    const need = await updateInstitutionNeed(req.user.id, needId, input);

    res.status(200).json({
      success: true,
      message: 'Institutional requirement updated successfully',
      data: {
        need,
      },
    });
  }
);

export const closeNeedHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const needId = needIdParamSchema.parse(req.params.needId);
    const input = parseCloseNeedInput(req.body);
    const need = await closeInstitutionNeed(req.user.id, needId, input);

    res.status(200).json({
      success: true,
      message: 'Institutional requirement closed successfully',
      data: {
        need,
      },
    });
  }
);
