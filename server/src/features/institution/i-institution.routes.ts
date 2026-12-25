import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  acceptContributionHandler,
  cancelContributionHandler,
  confirmReceiptHandler,
  getContributionDetailHandler,
  getContributionPhotoHandler,
  getInstitutionHistoryHandler,
  getInstitutionRequestHistoryHandler,
  listContributionsHandler,
  recordDeliveryHandler,
  rejectContributionHandler,
} from './i-contribution.controller';
import {
  acknowledgeMyInstitutionVisit,
  downloadDocumentContent,
  getInstitutionDashboard,
  decideInstitutionOccasion,
  getMyInstitution,
  listEligibleRestaurantsHandler,
  registerInstitution,
  removeDocument,
  requestMyInstitutionVisitReschedule,
  reuploadDocument,
  updateMyInstitutionProfile,
  uploadDocument,
} from './i-institution.controller';
import {
  acceptFoodOfferInstitutionController,
  cancelFoodOfferInstitutionController,
  confirmFoodOfferReceiptInstitutionController,
  coordinateFoodOfferPickupInstitutionController,
  listInstitutionFoodOffersController,
  rejectFoodOfferInstitutionController,
} from '../restaurant/r-food-offer.controller';
import {
  closeNeedHandler,
  createNeedHandler,
  getNeedDetailHandler,
  listNeedsHandler,
  updateNeedHandler,
} from './i-need.controller';
import {
  getUtilisationStockHandler,
  listUtilisationReportsHandler,
  submitUtilisationReportHandler,
} from './i-utilisation.controller';
import {
  createDonationImpactUpdateHandler,
  getInstitutionUtilisationReportHandler,
  listInstitutionDonationImpactUpdatesHandler,
  respondUtilisationClarificationHandler,
  streamImpactEvidenceBufferHandler,
  uploadInstitutionUtilisationEvidenceHandler,
} from './i-impacttrack.controller';
import { parseImpactEvidenceUpload } from './i-impacttrack-upload';

const router = Router();

router.use(authenticate);

router.post(
  '/documents/upload',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  uploadDocument
);
router.post(
  '/documents/:documentId/reupload',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  reuploadDocument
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
router.patch(
  '/me/visit/acknowledge',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  acknowledgeMyInstitutionVisit
);
router.patch(
  '/me/visit/reschedule',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  requestMyInstitutionVisitReschedule
);
router.get(
  '/dashboard',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  getInstitutionDashboard
);
router.patch(
  '/occasions/:occasionId/decision',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  decideInstitutionOccasion
);
router.patch(
  '/profile',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  updateMyInstitutionProfile
);
router.get(
  '/history',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  getInstitutionHistoryHandler
);

router.get(
  '/utilisation/stock',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  getUtilisationStockHandler
);
router.get(
  '/contributions/:contributionId/impact-updates',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  listInstitutionDonationImpactUpdatesHandler
);
router.post(
  '/contributions/:contributionId/impact-updates',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  parseImpactEvidenceUpload,
  createDonationImpactUpdateHandler
);
router.get(
  '/impact-update-evidence/:evidenceId',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  streamImpactEvidenceBufferHandler
);
router.post(
  '/utilisation/reports',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  submitUtilisationReportHandler
);
router.get(
  '/utilisation/reports',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  listUtilisationReportsHandler
);
router.get(
  '/utilisation/reports/:reportId',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  getInstitutionUtilisationReportHandler
);
router.post(
  '/utilisation/reports/:reportId/clarification-response',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  respondUtilisationClarificationHandler
);
router.post(
  '/utilisation/reports/:reportId/evidence',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  parseImpactEvidenceUpload,
  uploadInstitutionUtilisationEvidenceHandler
);

router.post(
  '/needs',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  createNeedHandler
);
router.get(
  '/eligible-restaurants',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  listEligibleRestaurantsHandler
);

router.get(
  '/needs',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  listNeedsHandler
);
router.get(
  '/needs/:needId',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  getNeedDetailHandler
);
router.get(
  '/needs/:needId/history',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  getInstitutionRequestHistoryHandler
);
router.patch(
  '/needs/:needId',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  updateNeedHandler
);
router.patch(
  '/needs/:needId/close',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  closeNeedHandler
);

router.get(
  '/contributions',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  listContributionsHandler
);
router.get(
  '/contributions/:contributionId',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  getContributionDetailHandler
);
router.get(
  '/contributions/:contributionId/photo',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  getContributionPhotoHandler
);
router.patch(
  '/contributions/:contributionId/accept',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  acceptContributionHandler
);
router.patch(
  '/contributions/:contributionId/cancel',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  cancelContributionHandler
);
router.patch(
  '/contributions/:contributionId/reject',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  rejectContributionHandler
);
router.patch(
  '/contributions/:contributionId/delivery',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  recordDeliveryHandler
);
router.patch(
  '/contributions/:contributionId/confirm-receipt',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  confirmReceiptHandler
);

router.get(
  '/food-offers',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  listInstitutionFoodOffersController
);
router.patch(
  '/food-offers/:offerId/accept',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  acceptFoodOfferInstitutionController
);
router.patch(
  '/food-offers/:offerId/reject',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  rejectFoodOfferInstitutionController
);
router.patch(
  '/food-offers/:offerId/pickup',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  coordinateFoodOfferPickupInstitutionController
);
router.patch(
  '/food-offers/:offerId/confirm-receipt',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  confirmFoodOfferReceiptInstitutionController
);
router.patch(
  '/food-offers/:offerId/cancel',
  authorizeRoles('INSTITUTION_REPRESENTATIVE'),
  cancelFoodOfferInstitutionController
);

export default router;
