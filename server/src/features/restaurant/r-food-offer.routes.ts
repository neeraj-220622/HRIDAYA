import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { requireApprovedRestaurant } from '../../middleware/restaurant.middleware';
import {
  acceptFoodOfferInstitutionController,
  cancelFoodOfferController,
  confirmFoodOfferReceiptInstitutionController,
  coordinateFoodOfferDeliveryRestaurantController,
  coordinateFoodOfferPickupInstitutionController,
  createFoodOfferController,
  getFoodOfferDetailController,
  getFoodOfferPhotoController,
  listInstitutionFoodOffersController,
  listMatchingNeedsController,
  listMyFoodOffersController,
  publishFoodOfferController,
  rejectFoodOfferInstitutionController,
  submitOfferToNeedController,
  updateFoodOfferController,
} from './r-food-offer.controller';
import { parseOptionalFoodOfferPhoto } from './r-food-offer-upload';

const router = Router();

router.use(authenticate);

// Restaurant routes (strictly APPROVED RESTAURANT_REPRESENTATIVE)
router.post(
  '/',
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  requireApprovedRestaurant,
  parseOptionalFoodOfferPhoto,
  createFoodOfferController
);
router.get(
  '/mine',
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  requireApprovedRestaurant,
  listMyFoodOffersController
);
router.get(
  '/matching-needs',
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  requireApprovedRestaurant,
  listMatchingNeedsController
);

// Institution discovery route alias
router.get(
  '/available',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  listInstitutionFoodOffersController
);

router.get(
  '/:offerId/matching-needs',
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  requireApprovedRestaurant,
  listMatchingNeedsController
);
router.get(
  '/:offerId/photo',
  authorizeRoles('RESTAURANT_REPRESENTATIVE', 'INSTITUTION_REPRESENTATIVE'),
  getFoodOfferPhotoController
);
router.get(
  '/:offerId',
  authorizeRoles('RESTAURANT_REPRESENTATIVE', 'INSTITUTION_REPRESENTATIVE'),
  getFoodOfferDetailController
);
router.patch(
  '/:offerId',
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  requireApprovedRestaurant,
  updateFoodOfferController
);
router.post(
  '/:offerId/publish',
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  requireApprovedRestaurant,
  publishFoodOfferController
);
router.post(
  '/:offerId/submit-to-need',
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  requireApprovedRestaurant,
  submitOfferToNeedController
);
router.patch(
  '/:offerId/cancel',
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  requireApprovedRestaurant,
  cancelFoodOfferController
);
router.patch(
  '/:offerId/delivery',
  authorizeRoles('RESTAURANT_REPRESENTATIVE'),
  requireApprovedRestaurant,
  coordinateFoodOfferDeliveryRestaurantController
);

// Institution action routes on /api/food-offers/:offerId/*
router.patch(
  '/:offerId/accept',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  acceptFoodOfferInstitutionController
);
router.patch(
  '/:offerId/reject',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  rejectFoodOfferInstitutionController
);
router.patch(
  '/:offerId/pickup',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  coordinateFoodOfferPickupInstitutionController
);
router.patch(
  '/:offerId/confirm-receipt',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  confirmFoodOfferReceiptInstitutionController
);

export default router;
