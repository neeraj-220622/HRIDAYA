import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  downloadDocumentContent,
  getInstitutionDashboard,
  getMyInstitution,
  registerInstitution,
  removeDocument,
  uploadDocument,
} from './i-institution.controller';

const router = Router();

router.use(authenticate);

router.post(
  '/documents/upload',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  uploadDocument
);
router.get(
  '/documents/:documentId/content',
  authorizeRoles('INSTITUTION_REPRESENTATIVE', 'ADMIN', 'VERIFICATION_OFFICER'),
  downloadDocumentContent
);
router.delete(
  '/documents/:documentId',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  removeDocument
);

router.post(
  '/register',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  registerInstitution
);
router.get(
  '/me',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  getMyInstitution
);
router.get(
  '/dashboard',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  getInstitutionDashboard
);

export default router;
