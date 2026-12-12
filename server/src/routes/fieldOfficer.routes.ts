import { Router } from 'express';
import {
  deleteEvidence,
  downloadReportPdf,
  getAssignmentDetail,
  getAssignments,
  getDashboard,
  getHistory,
  getProfile,
  getReportDetail,
  getVisit,
  registerFieldOfficer,
  requestReschedule,
  startVisit,
  streamEvidenceFile,
  streamInstitutionDocument,
  streamOwnProfileDocument,
  submitReport,
  updateChecklist,
  updateProfile,
  uploadEvidence,
} from '../controllers/fieldOfficer.controller';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import { uploadInspectionEvidenceFile } from '../middleware/evidenceUpload.middleware';
import { uploadFieldOfficerRegistrationDocuments } from '../middleware/fieldOfficerUpload.middleware';

const router = Router();

router.post(
  '/auth/register',
  uploadFieldOfficerRegistrationDocuments,
  registerFieldOfficer
);

router.use(authenticate, authorizeRoles('VERIFICATION_OFFICER'));

router.get('/profile', getProfile);
router.patch('/profile', updateProfile);
router.get('/profile/documents/:documentId', streamOwnProfileDocument);

router.get('/dashboard', getDashboard);
router.get('/assignments', getAssignments);
router.get('/assignments/:assignmentId', getAssignmentDetail);
router.get(
  '/assignments/:assignmentId/documents/:documentId',
  streamInstitutionDocument
);
router.post('/assignments/:assignmentId/start', startVisit);
router.post('/assignments/:assignmentId/reschedule-request', requestReschedule);

router.get('/visits/:visitId', getVisit);
router.put('/visits/:visitId/checklist', updateChecklist);
router.post(
  '/visits/:visitId/evidence',
  uploadInspectionEvidenceFile,
  uploadEvidence
);
router.delete('/visits/:visitId/evidence/:evidenceId', deleteEvidence);
router.get('/visits/:visitId/evidence/:evidenceId/file', streamEvidenceFile);
router.post('/visits/:visitId/submit', submitReport);

router.get('/history', getHistory);
router.get('/reports/:reportId', getReportDetail);
router.get('/reports/:reportId/pdf', downloadReportPdf);

export default router;
