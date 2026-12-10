import { Router } from 'express';
import {
  getMyRestaurant,
  getRestaurantDocumentAdmin,
  submitGoogleRestaurantOnboarding,
  verifyRestaurantDashboardAccess,
} from '../controllers/restaurant.controller';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import { requireApprovedRestaurant } from '../middleware/restaurant.middleware';
import { uploadRestaurantDocuments } from '../middleware/upload.middleware';

const router = Router();

router.post(
  '/onboarding',
  authenticate,
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  uploadRestaurantDocuments,
  submitGoogleRestaurantOnboarding
);

router.get(
  '/me',
  authenticate,
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  getMyRestaurant
);

router.get(
  '/dashboard-access',
  authenticate,
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  requireApprovedRestaurant,
  verifyRestaurantDashboardAccess
);

router.get(
  '/:id/documents/:documentId',
  authenticate,
  authorizeRoles('ADMIN'),
  getRestaurantDocumentAdmin
);

export default router;
