import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  getMyInstitution,
  registerInstitution,
} from './i-institution.controller';

const router = Router();

router.use(authenticate, authorizeRoles('INSTITUTION_REPRESENTATIVE'));

router.post('/register', registerInstitution);
router.get('/me', getMyInstitution);

export default router;
