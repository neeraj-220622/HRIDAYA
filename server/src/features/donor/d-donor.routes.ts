import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  confirmReceipt,
  getCommunities,
  getCommunityById,
  getCommunityDonationsController,
  getDonationByIdController,
  getDonationPhotoController,
  getMyCommunities,
  getMyDonations,
  getMyOccasions,
  getNeedByIdController,
  getNeeds,
  getOnboarding,
  getWorkspace,
  joinCommunity,
  patchCommunityMember,
  patchDriveComplete,
  patchDriveInventory,
  patchDrivePickup,
  postCommunity,
  postDrive,
  postOccasionRequest,
  skipOnboarding,
  submitDonation,
  updateDonationDelivery,
  upsertOnboarding,
} from './d-donor.controller';

import { parseOptionalDonationPhoto } from './d-donation-upload';

const router = Router();

router.use(authenticate, authorizeRoles('DONOR'));

router.get('/workspace', getWorkspace);

router.get('/onboarding', getOnboarding);
router.put('/onboarding', upsertOnboarding);
router.post('/onboarding/skip', skipOnboarding);

router.get('/needs', getNeeds);
router.get('/needs/:id', getNeedByIdController);

router.get('/donations', getMyDonations);
router.get('/donations/my', getMyDonations);
router.post('/donations', parseOptionalDonationPhoto, submitDonation);
router.get('/donations/:id', getDonationByIdController);
router.get('/donations/:id/photo', getDonationPhotoController);
router.patch('/donations/:id/delivery', updateDonationDelivery);
router.patch('/donations/:id/receipt', confirmReceipt);

router.get('/communities', getCommunities);
router.get('/communities/my', getMyCommunities);
router.post('/communities', postCommunity);
router.get('/communities/:id', getCommunityById);
router.get('/communities/:id/donations', getCommunityDonationsController);
router.post('/communities/:id/join', joinCommunity);
router.patch('/communities/:id/members/:memberId', patchCommunityMember);

router.post('/drives', postDrive);
router.patch('/drives/:id/inventory', patchDriveInventory);
router.patch('/drives/:id/pickup', patchDrivePickup);
router.patch('/drives/:id/complete', patchDriveComplete);

router.get('/occasions', getMyOccasions);
router.post('/occasions', postOccasionRequest);

export default router;
