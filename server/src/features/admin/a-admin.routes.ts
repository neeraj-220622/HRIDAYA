import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  assignInstitutionOfficerHandler,
  decideInstitutionHandler,
  decideRestaurantHandler,
  getComplaints,
  getDonations,
  getFieldOfficers,
  getFoodOffers,
  getInspections,
  getInstitutionInspectionReport,
  getInstitutions,
  getInstitutionInspectionReportPdf,
  getNeeds,
  getOverview,
  getReports,
  getRestaurants,
  getUsers,
  patchInspectionReassign,
  patchUserStatus,
  postFieldOfficer,
  streamInspectionEvidence,
  streamInstitutionDocument,
  streamRestaurantDocument,
} from './a-admin.controller';
import {
  assignImpactPartnerHandler,
  createUtilisationCorrectionHandler,
  getAdminUtilisationDetailHandler,
  listAdminConcernsHandler,
  listAdminUtilisationHandler,
  listImpactPartnersHandler,
  reviewAdminConcernHandler,
  reviewAdminUtilisationHandler,
  reviewImpactFindingsHandler,
  reviewImpactPartnerHandler,
  streamImpactEvidenceBufferHandler,
} from '../institution/i-impacttrack.controller';

const router = Router();

// Strictly enforce JWT authentication + ADMIN role on all administrative endpoints
router.use(authenticate, authorizeRoles('ADMIN'));

router.get('/overview', getOverview);

router.get('/institutions', getInstitutions);
router.get('/institutions/:id/documents/:docId', streamInstitutionDocument);
router.get('/institutions/:id/inspection-report', getInstitutionInspectionReport);
router.get('/institutions/:id/inspection-report/pdf', getInstitutionInspectionReportPdf);
router.post('/institutions/:id/assign-officer', assignInstitutionOfficerHandler);
router.patch('/institutions/:id/decision', decideInstitutionHandler);

router.get('/restaurants', getRestaurants);
router.get('/restaurants/:id/documents/:docId', streamRestaurantDocument);
router.patch('/restaurants/:id/decision', decideRestaurantHandler);

router.get('/field-officers', getFieldOfficers);
router.post('/field-officers', postFieldOfficer);
router.get('/inspections', getInspections);
router.get('/inspections/evidence/:evidenceId', streamInspectionEvidence);
router.patch('/inspections/:id/reassign', patchInspectionReassign);

router.get('/users', getUsers);
router.patch('/users/:id/status', patchUserStatus);

router.get('/needs', getNeeds);
router.get('/donations', getDonations);
router.get('/food-offers', getFoodOffers);
router.get('/complaints', getComplaints);
router.get('/reports', getReports);

router.get('/utilisation-reports', listAdminUtilisationHandler);
router.get('/utilisation-reports/:reportId', getAdminUtilisationDetailHandler);
router.post('/utilisation-reports/:reportId/review', reviewAdminUtilisationHandler);
router.post('/utilisation-reports/:reportId/corrections', createUtilisationCorrectionHandler);
router.post('/utilisation-reports/:reportId/verification-assignments', assignImpactPartnerHandler);
router.post('/verification-assignments/:assignmentId/review-findings', reviewImpactFindingsHandler);
router.get('/utilisation-evidence/:evidenceId', streamImpactEvidenceBufferHandler);
router.get('/verification-partners', listImpactPartnersHandler);
router.patch('/verification-partners/:partnerId/review', reviewImpactPartnerHandler);
router.get('/utilisation-concerns', listAdminConcernsHandler);
router.patch('/utilisation-concerns/:concernId/review', reviewAdminConcernHandler);

export default router;
