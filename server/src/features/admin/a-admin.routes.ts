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

export default router;
