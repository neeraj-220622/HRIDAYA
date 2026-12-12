import { Request, Response } from 'express';
import { AppError } from '../middleware/error.middleware';
import { validateAndStoreEvidenceFile } from '../middleware/evidenceUpload.middleware';
import {
  cleanupFieldOfficerDocuments,
  saveFieldOfficerRegistrationDocuments,
} from '../middleware/fieldOfficerUpload.middleware';
import {
  addVisitEvidence,
  getAssignmentDetailsForOfficer,
  getEvidenceFileForOfficer,
  getFieldOfficerOwnDocument,
  getFieldOfficerProfile,
  getInstitutionDocumentForOfficer,
  getOfficerDashboard,
  getReportDetailsForOfficer,
  getVisitWorkspace,
  listOfficerAssignments,
  listOfficerInspectionHistory,
  registerFieldOfficerProfile,
  removeVisitEvidence,
  requestAssignmentReschedule,
  saveVisitChecklist,
  startAssignedVisit,
  submitInspectionVisitReport,
  updateFieldOfficerProfile,
} from '../services/fieldOfficer.service';
import { generateInspectionReportPdf } from '../services/inspectionPdf.service';
import { sendPrivateBinaryResponse } from '../services/privateDocumentStorage.service';
import '../types/auth.types';
import { asyncHandler } from '../utils/asyncHandler';
import {
  rescheduleRequestSchema,
  saveChecklistSchema,
  submitReportSchema,
  updateOfficerProfileSchema,
  uploadEvidenceBodySchema,
} from '../validators/fieldOfficer.validator';
import { fieldOfficerRegisterSchema } from '../validators/fieldOfficerAuth.validator';

export const registerFieldOfficer = asyncHandler(
  async (req: Request, res: Response) => {
    const input = fieldOfficerRegisterSchema.parse(req.body);
    const docs = await saveFieldOfficerRegistrationDocuments(req);

    try {
      const result = await registerFieldOfficerProfile(input, docs);
      res.status(201).json({
        success: true,
        message:
          'Your Field Officer account has been created successfully. Please verify your email address before signing in.',
        data: {
          ...result,
          requiresEmailVerification: true,
        },
      });
    } catch (error) {
      await cleanupFieldOfficerDocuments([
        docs.qualificationCertificate,
        docs.experienceCertificate,
      ]);
      throw error;
    }
  }
);

export const getProfile = asyncHandler(async (req: Request, res: Response) => {
  const data = await getFieldOfficerProfile(req.user!.id);
  res.status(200).json({ success: true, data });
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const parsed = updateOfficerProfileSchema.parse(req.body);
  const data = await updateFieldOfficerProfile(req.user!.id, parsed);
  res.status(200).json({
    success: true,
    message: 'Field Officer profile updated',
    data,
  });
});

export const streamOwnProfileDocument = asyncHandler(
  async (req: Request, res: Response) => {
    const doc = await getFieldOfficerOwnDocument(
      req.user!.id,
      String(req.params.documentId)
    );
    sendPrivateBinaryResponse(res, {
      binary: doc.binary,
      mimeType: doc.mimeType,
      fileName: doc.originalName,
    });
  }
);

export const getDashboard = asyncHandler(async (req: Request, res: Response) => {
  const data = await getOfficerDashboard(req.user!.id);
  res.status(200).json({ success: true, data });
});

export const getAssignments = asyncHandler(async (req: Request, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const assignments = await listOfficerAssignments(req.user!.id, { search, status });
  res.status(200).json({ success: true, data: { assignments } });
});

export const getAssignmentDetail = asyncHandler(async (req: Request, res: Response) => {
  const data = await getAssignmentDetailsForOfficer(
    String(req.params.assignmentId),
    req.user!.id
  );
  res.status(200).json({ success: true, data });
});

export const streamInstitutionDocument = asyncHandler(
  async (req: Request, res: Response) => {
    const doc = await getInstitutionDocumentForOfficer(
      String(req.params.assignmentId),
      String(req.params.documentId),
      req.user!.id
    );
    sendPrivateBinaryResponse(res, {
      binary: doc.binary,
      mimeType: doc.mimeType,
      fileName: doc.originalName,
    });
  }
);

export const startVisit = asyncHandler(async (req: Request, res: Response) => {
  const result = await startAssignedVisit(
    String(req.params.assignmentId),
    req.user!.id
  );
  res.status(200).json({
    success: true,
    message: 'Inspection visit started',
    data: result,
  });
});

export const requestReschedule = asyncHandler(async (req: Request, res: Response) => {
  const parsed = rescheduleRequestSchema.parse(req.body);
  const result = await requestAssignmentReschedule(
    String(req.params.assignmentId),
    req.user!.id,
    parsed
  );
  res.status(200).json({
    success: true,
    message: 'Reschedule request recorded',
    data: result,
  });
});

export const getVisit = asyncHandler(async (req: Request, res: Response) => {
  const data = await getVisitWorkspace(String(req.params.visitId), req.user!.id);
  res.status(200).json({ success: true, data });
});

export const updateChecklist = asyncHandler(async (req: Request, res: Response) => {
  const parsed = saveChecklistSchema.parse(req.body);
  const checklistResponses = await saveVisitChecklist(
    String(req.params.visitId),
    req.user!.id,
    parsed
  );
  res.status(200).json({
    success: true,
    message: 'Checklist progress saved',
    data: { checklistResponses },
  });
});

export const uploadEvidence = asyncHandler(async (req: Request, res: Response) => {
  const parsed = uploadEvidenceBodySchema.parse(req.body);
  const storedFile = await validateAndStoreEvidenceFile(req);
  const evidence = await addVisitEvidence(
    String(req.params.visitId),
    req.user!.id,
    storedFile,
    parsed
  );
  res.status(201).json({
    success: true,
    message: 'Evidence uploaded securely',
    data: { evidence },
  });
});

export const deleteEvidence = asyncHandler(async (req: Request, res: Response) => {
  await removeVisitEvidence(
    String(req.params.visitId),
    String(req.params.evidenceId),
    req.user!.id
  );
  res.status(200).json({ success: true, message: 'Evidence removed' });
});

export const streamEvidenceFile = asyncHandler(async (req: Request, res: Response) => {
  const file = await getEvidenceFileForOfficer(
    String(req.params.visitId),
    String(req.params.evidenceId),
    req.user!.id
  );
  sendPrivateBinaryResponse(res, {
    binary: file.binary,
    mimeType: file.mimeType,
    fileName: file.originalName,
  });
});

export const submitReport = asyncHandler(async (req: Request, res: Response) => {
  const parsed = submitReportSchema.parse(req.body);
  const report = await submitInspectionVisitReport(
    String(req.params.visitId),
    req.user!.id,
    parsed
  );
  res.status(201).json({
    success: true,
    message: 'Inspection report submitted for Admin review',
    data: { report },
  });
});

export const getHistory = asyncHandler(async (req: Request, res: Response) => {
  const outcome = typeof req.query.outcome === 'string' ? req.query.outcome : undefined;
  const reports = await listOfficerInspectionHistory(req.user!.id, outcome);
  res.status(200).json({ success: true, data: { reports } });
});

export const getReportDetail = asyncHandler(async (req: Request, res: Response) => {
  const report = await getReportDetailsForOfficer(
    String(req.params.reportId),
    req.user!.id
  );
  res.status(200).json({ success: true, data: { report } });
});

export const downloadReportPdf = asyncHandler(async (req: Request, res: Response) => {
  const report = await getReportDetailsForOfficer(
    String(req.params.reportId),
    req.user!.id
  );
  if (!report) {
    throw new AppError('Inspection report not found', 404);
  }
  const pdfBuffer = await generateInspectionReportPdf(report);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="HRIDAYA-Inspection-Report-${report.reportCode}.pdf"`
  );
  res.setHeader('Content-Length', String(pdfBuffer.length));
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.send(pdfBuffer);
});
