import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import '../../types/auth.types';
import { asyncHandler } from '../../utils/asyncHandler';
import { parseMultipartDocumentRequest } from './i-institution-multipart';
import {
  acknowledgeInstitutionVisit,
  createInstitutionApplication,
  deleteInstitutionDocument,
  getInstitutionDashboardSummary,
  decideInstitutionOccasionRequest,
  getInstitutionDocumentContent,
  listEligibleRestaurantsForInstitution,
  getMyInstitutionApplication,
  requestInstitutionVisitReschedule,
  reuploadInstitutionDocument,
  updateInstitutionProfile,
  uploadInstitutionDocument,
} from './i-institution.service';
import {
  documentCategorySchema,
  documentIdParamSchema,
  parseCreateInstitutionApplication,
  parseRequestVisitRescheduleInput,
  parseUpdateInstitutionProfileInput,
} from './i-institution.validator';

export const uploadDocument = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const parsedMultipart = await parseMultipartDocumentRequest(req);
    const category = documentCategorySchema.parse(parsedMultipart.fields.category);

    if (!parsedMultipart.file) {
      throw new AppError('A document file is required', 400, 'MISSING_DOCUMENT_FILE');
    }

    const document = await uploadInstitutionDocument(req.user.id, category, {
      originalFileName: parsedMultipart.file.originalFileName,
      mimeType: parsedMultipart.file.mimeType,
      buffer: parsedMultipart.file.buffer,
    });

    res.status(201).json({
      success: true,
      message: 'Verification document uploaded successfully',
      data: {
        document,
      },
    });
  }
);

export const reuploadDocument = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const documentId = documentIdParamSchema.parse(req.params.documentId);
    const parsedMultipart = await parseMultipartDocumentRequest(req);

    if (!parsedMultipart.file) {
      throw new AppError('A replacement document file is required', 400, 'MISSING_DOCUMENT_FILE');
    }

    const document = await reuploadInstitutionDocument(req.user.id, documentId, {
      originalFileName: parsedMultipart.file.originalFileName,
      mimeType: parsedMultipart.file.mimeType,
      buffer: parsedMultipart.file.buffer,
    });

    res.status(200).json({
      success: true,
      message: 'Verification document replaced successfully',
      data: {
        document,
      },
    });
  }
);

export const downloadDocumentContent = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const documentId = documentIdParamSchema.parse(req.params.documentId);
    const result = await getInstitutionDocumentContent(
      req.user.id,
      req.user.role,
      documentId
    );

    const safeFileName = result.originalFileName.replace(/"/g, '');
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `inline; filename="${safeFileName}"`);
    res.status(200).send(result.buffer);
  }
);

export const removeDocument = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const documentId = documentIdParamSchema.parse(req.params.documentId);
    await deleteInstitutionDocument(req.user.id, documentId);

    res.status(200).json({
      success: true,
      message: 'Verification document removed successfully',
    });
  }
);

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

export const getInstitutionDashboard = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const dashboard = await getInstitutionDashboardSummary(req.user.id);

    res.status(200).json({
      success: true,
      message: 'Institution dashboard fetched successfully',
      data: dashboard,
    });
  }
);

export const decideInstitutionOccasion = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const decision = req.body?.decision;
    const remarks = req.body?.remarks;
    if (!['APPROVED', 'REJECTED'].includes(decision) ||
        (remarks !== undefined && typeof remarks !== 'string')) {
      throw new AppError('Invalid occasion decision', 400);
    }
    const request = await decideInstitutionOccasionRequest(
      req.user.id,
      String(req.params.occasionId),
      decision,
      remarks
    );
    res.status(200).json({
      success: true,
      message: 'Special occasion request decision saved',
      data: { occasionRequest: request },
    });
  }
);

export const updateMyInstitutionProfile = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const input = parseUpdateInstitutionProfileInput(req.body);
    const institution = await updateInstitutionProfile(req.user.id, input);

    res.status(200).json({
      success: true,
      message: 'Institution profile updated successfully',
      data: {
        institution,
      },
    });
  }
);

export const acknowledgeMyInstitutionVisit = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const institution = await acknowledgeInstitutionVisit(req.user.id);

    res.status(200).json({
      success: true,
      message: 'Physical verification visit acknowledged successfully',
      data: {
        institution,
      },
    });
  }
);

export const requestMyInstitutionVisitReschedule = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const input = parseRequestVisitRescheduleInput(req.body);
    const institution = await requestInstitutionVisitReschedule(req.user.id, input);

    res.status(200).json({
      success: true,
      message: 'Visit reschedule request submitted to verification officer',
      data: {
        institution,
      },
    });
  }
);

export const listEligibleRestaurantsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const restaurants = await listEligibleRestaurantsForInstitution(req.user.id, search);
    res.status(200).json({
      success: true,
      data: { restaurants },
    });
  }
);
