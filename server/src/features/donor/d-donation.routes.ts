import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  confirmReceipt,
  getDonationByIdController,
  getDonationPhotoController,
  getMyDonations,
  submitDonation,
  updateDonationDelivery,
} from './d-donor.controller';
import { parseOptionalDonationPhoto } from './d-donation-upload';
import {
  donorUtilisationHandler,
  listDonorDonationImpactUpdatesHandler,
  listMyConcernsHandler,
  raiseDonorConcernHandler,
  streamImpactEvidenceBufferHandler,
} from '../institution/i-impacttrack.controller';

const router = Router();

router.get(
  '/:id/photo',
  authenticate,
  authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE', 'INSTITUTION_REPRESENTATIVE'),
  getDonationPhotoController
);

router.use(authenticate, authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'));

router.get('/concerns/my', listMyConcernsHandler);
router.get('/:id/impact-updates', listDonorDonationImpactUpdatesHandler);
router.get('/:id/utilisation', donorUtilisationHandler);
router.post('/:id/utilisation-concerns', raiseDonorConcernHandler);
router.get('/utilisation-evidence/:evidenceId', streamImpactEvidenceBufferHandler);
router.get('/impact-update-evidence/:evidenceId', streamImpactEvidenceBufferHandler);
router.post('/', parseOptionalDonationPhoto, submitDonation);
router.get('/my', getMyDonations);
router.get('/:id', getDonationByIdController);
router.patch('/:id/delivery', updateDonationDelivery);
router.patch('/:id/receipt', confirmReceipt);

export default router;
