import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import '../../types/auth.types';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  assignVerificationOfficer,
  decideInstitutionVerification,
  getVerificationApplicationDetail,
  listAssignedInstitutionsForOfficer,
  listVerificationApplicationsForAdmin,
  listVerificationOfficers,
  scheduleOrReschedulePhysicalVisit,
  submitInspectionReport,
} from './i-verification.service';
import {
  adminVerificationDecisionSchema,
  assignVerificationOfficerSchema,
  listVerificationApplicationsQuerySchema,
  scheduleVerificationVisitSchema,
  submitInspectionReportSchema,
  verificationInstitutionIdParamSchema,
} from './i-verification.validator';

export const listOfficersHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const officers = await listVerificationOfficers(req.user.id);

    res.status(200).json({
      success: true,
      message: 'Verification officers fetched successfully',
      data: {
        officers,
      },
    });
  }
);

export const listApplicationsAdminHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const filters = listVerificationApplicationsQuerySchema.parse(req.query);
    const applications = await listVerificationApplicationsForAdmin(
      req.user.id,
      filters
    );

    res.status(200).json({
      success: true,
      message: 'Institution verification applications fetched successfully',
      data: {
        applications,
      },
    });
  }
);

export const listAssignedOfficerApplicationsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const applications = await listAssignedInstitutionsForOfficer(req.user.id);

    res.status(200).json({
      success: true,
      message: 'Assigned verification applications fetched successfully',
      data: {
        applications,
      },
    });
  }
);

export const getApplicationDetailHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const institutionId = verificationInstitutionIdParamSchema.parse(
      req.params.institutionId
    );
    const application = await getVerificationApplicationDetail(
      req.user.id,
      req.user.role,
      institutionId
    );

    res.status(200).json({
      success: true,
      message: 'Institution verification detail fetched successfully',
      data: {
        application,
      },
    });
  }
);

export const assignOfficerHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const input = assignVerificationOfficerSchema.parse(req.body ?? {});
    const application = await assignVerificationOfficer(req.user.id, input);

    res.status(200).json({
      success: true,
      message: 'Field verification officer assigned successfully',
      data: {
        application,
      },
    });
  }
);

export const scheduleVisitHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const institutionId = verificationInstitutionIdParamSchema.parse(
      req.params.institutionId
    );
    const input = scheduleVerificationVisitSchema.parse(req.body ?? {});
    const application = await scheduleOrReschedulePhysicalVisit(
      req.user.id,
      institutionId,
      input
    );

    res.status(200).json({
      success: true,
      message: 'Physical verification visit schedule updated successfully',
      data: {
        application,
      },
    });
  }
);

export const submitInspectionHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const input = submitInspectionReportSchema.parse(req.body ?? {});
    const application = await submitInspectionReport(req.user.id, input);

    res.status(200).json({
      success: true,
      message: 'Physical verification inspection report submitted successfully',
      data: {
        application,
      },
    });
  }
);

export const adminDecisionHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const institutionId = verificationInstitutionIdParamSchema.parse(
      req.params.institutionId
    );
    const input = adminVerificationDecisionSchema.parse(req.body ?? {});
    const application = await decideInstitutionVerification(
      req.user.id,
      institutionId,
      input
    );

    res.status(200).json({
      success: true,
      message: 'Administrative verification decision recorded successfully',
      data: {
        application,
      },
    });
  }
);
