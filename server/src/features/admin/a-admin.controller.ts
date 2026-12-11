import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { UserRole } from '../../models/user.model';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  assignFieldOfficerToInstitution,
  createFieldOfficer,
  decideInstitutionApplication,
  decideRestaurantApplication,
  getAdminInstitutionInspectionReport,
  getAdminInstitutionInspectionReportPdf,
  getAdminOverview,
  getAdminReportsAnalytics,
  getInstitutionPrivateDocumentFile,
  getInspectionEvidenceFile,
  getRestaurantPrivateDocumentFile,
  listAdminComplaints,
  listAdminDonations,
  listAdminFoodOffers,
  listAdminInspections,
  listAdminInstitutions,
  listAdminNeeds,
  listAdminRestaurants,
  listFieldOfficers,
  listPlatformUsers,
  reassignInspection,
  updatePlatformUserStatus,
} from './a-admin.service';
import {
  assignOfficerSchema,
  createFieldOfficerSchema,
  institutionDecisionSchema,
  listUsersQuerySchema,
  reassignInspectionSchema,
  restaurantDecisionSchema,
  updateUserStatusSchema,
} from './a-admin.validator';

function requireAdminActor(req: Request): { id: string; role: UserRole } {
  if (!req.user?.id || req.user.role !== 'ADMIN') {
    throw new AppError('Administrator authorization required', 403);
  }
  return req.user;
}

function safeHeaderFilename(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export const getOverview = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const data = await getAdminOverview();
    res.status(200).json({
      success: true,
      message: 'Admin overview fetched successfully',
      data,
    });
  }
);

export const getInstitutions = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const institutions = await listAdminInstitutions();
    res.status(200).json({
      success: true,
      message: 'Institution applications fetched successfully',
      data: { institutions },
    });
  }
);

export const getInstitutionInspectionReport = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const report = await getAdminInstitutionInspectionReport(
      String(req.params.id ?? '')
    );
    res.status(200).json({
      success: true,
      message: report
        ? 'Inspection report fetched successfully'
        : 'No inspection report submitted yet',
      data: { report },
    });
  }
);

export const getInstitutionInspectionReportPdf = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { pdfBuffer, reportCode } = await getAdminInstitutionInspectionReportPdf(
      String(req.params.id ?? '')
    );
    const safeCode = safeHeaderFilename(reportCode);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="HRIDAYA-Inspection-Report-${safeCode}.pdf"`
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(pdfBuffer);
  }
);

export const assignInstitutionOfficerHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = assignOfficerSchema.parse(req.body);
    const institution = await assignFieldOfficerToInstitution(
      String(req.params.id ?? ''),
      input,
      requireAdminActor(req)
    );
    res.status(200).json({
      success: true,
      message: 'Field Officer assigned successfully',
      data: { institution },
    });
  }
);

export const decideInstitutionHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = institutionDecisionSchema.parse(req.body);
    const institution = await decideInstitutionApplication(
      String(req.params.id ?? ''),
      input,
      requireAdminActor(req)
    );
    res.status(200).json({
      success: true,
      message: 'Institution verification decision recorded successfully',
      data: { institution },
    });
  }
);

export const streamInstitutionDocument = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const file = await getInstitutionPrivateDocumentFile(
      String(req.params.id ?? ''),
      String(req.params.docId ?? '')
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${safeHeaderFilename(file.fileName)}"`
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(file.filePath);
  }
);

export const streamInspectionEvidence = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const file = await getInspectionEvidenceFile(
      String(req.params.evidenceId ?? '')
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${safeHeaderFilename(file.fileName)}"`
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(file.filePath);
  }
);

export const getRestaurants = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const restaurants = await listAdminRestaurants();
    res.status(200).json({
      success: true,
      message: 'Restaurant applications fetched successfully',
      data: { restaurants },
    });
  }
);

export const decideRestaurantHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = restaurantDecisionSchema.parse(req.body);
    const restaurant = await decideRestaurantApplication(
      String(req.params.id ?? ''),
      input,
      requireAdminActor(req)
    );
    res.status(200).json({
      success: true,
      message: 'Restaurant verification decision recorded successfully',
      data: { restaurant },
    });
  }
);

export const streamRestaurantDocument = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const file = await getRestaurantPrivateDocumentFile(
      String(req.params.id ?? ''),
      String(req.params.docId ?? '')
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${safeHeaderFilename(file.fileName)}"`
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(file.filePath);
  }
);

export const getFieldOfficers = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const officers = await listFieldOfficers();
    res.status(200).json({
      success: true,
      message: 'Field Officers fetched successfully',
      data: { officers },
    });
  }
);

export const postFieldOfficer = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = createFieldOfficerSchema.parse(req.body);
    const officer = await createFieldOfficer(input, requireAdminActor(req));
    res.status(201).json({
      success: true,
      message: 'Field Officer account created successfully',
      data: { officer },
    });
  }
);

export const getInspections = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const inspections = await listAdminInspections();
    res.status(200).json({
      success: true,
      message: 'Inspection assignments fetched successfully',
      data: { inspections },
    });
  }
);

export const patchInspectionReassign = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = reassignInspectionSchema.parse(req.body);
    const inspection = await reassignInspection(
      String(req.params.id ?? ''),
      input,
      requireAdminActor(req)
    );
    res.status(200).json({
      success: true,
      message: 'Inspection reassigned successfully',
      data: { inspection },
    });
  }
);

export const getUsers = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = listUsersQuerySchema.parse(req.query);
    const users = await listPlatformUsers(query);
    res.status(200).json({
      success: true,
      message: 'Platform users fetched successfully',
      data: { users },
    });
  }
);

export const patchUserStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = updateUserStatusSchema.parse(req.body);
    const user = await updatePlatformUserStatus(
      String(req.params.id ?? ''),
      input.isActive,
      requireAdminActor(req)
    );
    res.status(200).json({
      success: true,
      message: 'User account status updated successfully',
      data: { user },
    });
  }
);

export const getNeeds = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const needs = await listAdminNeeds();
    res.status(200).json({
      success: true,
      message: 'Institutional needs fetched successfully',
      data: { needs },
    });
  }
);

export const getDonations = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const donations = await listAdminDonations();
    res.status(200).json({
      success: true,
      message: 'Donations fetched successfully',
      data: { donations },
    });
  }
);

export const getFoodOffers = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const foodOffers = await listAdminFoodOffers();
    res.status(200).json({
      success: true,
      message: 'Food offers fetched successfully',
      data: { foodOffers },
    });
  }
);

export const getComplaints = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const complaints = await listAdminComplaints();
    res.status(200).json({
      success: true,
      message: 'Complaints fetched successfully',
      data: { complaints },
    });
  }
);

export const getReports = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const data = await getAdminReportsAnalytics();
    res.status(200).json({
      success: true,
      message: 'Admin analytics reports generated successfully',
      data,
    });
  }
);
