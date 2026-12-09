import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import '../../types/auth.types';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  createInstitutionApplication,
  getMyInstitutionApplication,
} from './i-institution.service';
import { parseCreateInstitutionApplication } from './i-institution.validator';

export const registerInstitution = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const input = parseCreateInstitutionApplication(req.body);
    const institution = await createInstitutionApplication(req.user.id, input);

    res.status(201).json({
      success: true,
      message: 'Institution onboarding application submitted successfully',
      data: {
        institution,
      },
    });
  }
);

export const getMyInstitution = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const institution = await getMyInstitutionApplication(req.user.id);

    res.status(200).json({
      success: true,
      message: institution
        ? 'Institution application fetched successfully'
        : 'No institution application submitted yet',
      data: {
        institution,
      },
    });
  }
);
