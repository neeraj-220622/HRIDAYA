import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  decidePartnerAssignmentHandler,
  getMyPartnerApplicationHandler,
  getPartnerAssignmentDetailHandler,
  listPartnerAssignmentsHandler,
  submitPartnerApplicationHandler,
  submitPartnerFindingsHandler,
  uploadPartnerApplicationEvidenceHandler,
  uploadPartnerFindingEvidenceHandler,
} from './i-impacttrack.controller';
import { parseImpactEvidenceUpload } from './i-impacttrack-upload';

const router = Router();
router.use(authenticate);

router.post(
  '/application-evidence',
  authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'),
  parseImpactEvidenceUpload,
  uploadPartnerApplicationEvidenceHandler
);
router.post(
  '/applications',
  authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'),
  submitPartnerApplicationHandler
);
router.get('/me', authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'), getMyPartnerApplicationHandler);
router.get('/assignments', authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'), listPartnerAssignmentsHandler);
router.get('/assignments/:assignmentId', authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'), getPartnerAssignmentDetailHandler);
router.patch('/assignments/:assignmentId/decision', authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'), decidePartnerAssignmentHandler);
router.post('/assignments/:assignmentId/findings', authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'), submitPartnerFindingsHandler);
router.post(
  '/assignments/:assignmentId/evidence',
  authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'),
  parseImpactEvidenceUpload,
  uploadPartnerFindingEvidenceHandler
);

export default router;
