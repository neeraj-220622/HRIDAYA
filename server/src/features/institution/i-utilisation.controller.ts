import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  getInstitutionUtilisationStock,
  listInstitutionUtilisationReports,
  submitInstitutionUtilisationReport,
} from './i-utilisation.service';
import {
  stockQuerySchema,
  submitUtilisationReportSchema,
} from './i-utilisation.validator';

function requireUserId(req: Request): string {
  if (!req.user) throw new AppError('Authentication required', 401);
  return req.user.id;
}

export const getUtilisationStockHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = stockQuerySchema.parse(req.query);
    const stock = await getInstitutionUtilisationStock(requireUserId(req), query);
    res.status(200).json({ success: true, message: 'Utilisation stock fetched successfully', data: stock });
  }
);

export const submitUtilisationReportHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = submitUtilisationReportSchema.parse(req.body);
    const headerKey = req.get('Idempotency-Key') ?? undefined;
    const result = await submitInstitutionUtilisationReport(requireUserId(req), input, headerKey);
    res.status(result.duplicate ? 200 : 201).json({
      success: true,
      message: result.duplicate ? 'Existing utilisation report returned' : 'Utilisation report submitted successfully',
      data: result,
    });
  }
);

export const listUtilisationReportsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const reports = await listInstitutionUtilisationReports(requireUserId(req));
    res.status(200).json({ success: true, message: 'Utilisation reports fetched successfully', data: { reports } });
  }
);
