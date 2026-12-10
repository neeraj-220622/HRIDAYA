import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  adminDecisionHandler,
  assignOfficerHandler,
  getApplicationDetailHandler,
  listApplicationsAdminHandler,
  listAssignedOfficerApplicationsHandler,
  listOfficersHandler,
  scheduleVisitHandler,
  submitInspectionHandler,
} from './i-verification.controller';

const router = Router();

router.use(authenticate);

// Admin queues and assignment
router.get('/officers', authorizeRoles('ADMIN'), listOfficersHandler);
router.get('/applications', authorizeRoles('ADMIN'), listApplicationsAdminHandler);
router.post('/assign', authorizeRoles('ADMIN'), assignOfficerHandler);
router.patch(
  '/:institutionId/decision',
  authorizeRoles('ADMIN'),
  adminDecisionHandler
);

// Verification Officer workspace endpoints
router.get(
  '/assigned',
  authorizeRoles('VERIFICATION_OFFICER'),
  listAssignedOfficerApplicationsHandler
);
router.patch(
  '/applications/:institutionId/visit',
  authorizeRoles('VERIFICATION_OFFICER'),
  scheduleVisitHandler
);
router.post(
  '/inspection',
  authorizeRoles('VERIFICATION_OFFICER'),
  submitInspectionHandler
);

// Shared reviewer detail (strictly ADMIN or assigned VERIFICATION_OFFICER)
router.get(
  '/applications/:institutionId',
  authorizeRoles('ADMIN', 'VERIFICATION_OFFICER'),
  getApplicationDetailHandler
);

export default router;
