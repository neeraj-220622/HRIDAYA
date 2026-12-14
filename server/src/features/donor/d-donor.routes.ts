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
  getNearbyInstitutions,
  getNeedByIdController,
  getNeeds,
  getOnboarding,
  getWorkspace,
  joinCommunity,
  patchCommunityMember,
  patchDonorLocation,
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
const donorOnly = authorizeRoles('DONOR');
const donorOrCommunityRep = authorizeRoles(
  'DONOR',
  'COMMUNITY_REPRESENTATIVE'
);

router.use(authenticate);

// Scoped workspace snapshot & community-representative supported routes
router.get('/workspace', donorOrCommunityRep, getWorkspace);
router.patch('/location', donorOrCommunityRep, patchDonorLocation);
router.get('/institutions/nearby', donorOrCommunityRep, getNearbyInstitutions);

// Individual Donor Aadhaar KYC onboarding — strictly DONOR only
router.get('/onboarding', donorOnly, getOnboarding);
router.put('/onboarding', donorOnly, upsertOnboarding);
router.post('/onboarding/skip', donorOnly, skipOnboarding);

router.get('/needs', donorOrCommunityRep, getNeeds);
router.get('/needs/:id', donorOrCommunityRep, getNeedByIdController);

router.get('/donations', donorOrCommunityRep, getMyDonations);
router.get('/donations/my', donorOrCommunityRep, getMyDonations);
router.post(
  '/donations',
  donorOrCommunityRep,
  parseOptionalDonationPhoto,
  submitDonation
);
router.get('/donations/:id', donorOrCommunityRep, getDonationByIdController);
router.get(
  '/donations/:id/photo',
  donorOrCommunityRep,
  getDonationPhotoController
);
router.patch(
  '/donations/:id/delivery',
  donorOrCommunityRep,
  updateDonationDelivery
);
router.patch('/donations/:id/receipt', donorOrCommunityRep, confirmReceipt);

router.get('/communities', donorOrCommunityRep, getCommunities);
router.get('/communities/my', donorOrCommunityRep, getMyCommunities);
router.post('/communities', donorOrCommunityRep, postCommunity);
router.get('/communities/:id', donorOrCommunityRep, getCommunityById);
router.get(
  '/communities/:id/donations',
  donorOrCommunityRep,
  getCommunityDonationsController
);
router.post('/communities/:id/join', donorOrCommunityRep, joinCommunity);
router.patch(
  '/communities/:id/members/:memberId',
  donorOrCommunityRep,
  patchCommunityMember
);

// Community drives (ACTIVE community membership verified per drive/community in service)
router.post('/drives', donorOrCommunityRep, postDrive);
router.patch('/drives/:id/inventory', donorOrCommunityRep, patchDriveInventory);
router.patch('/drives/:id/pickup', donorOrCommunityRep, patchDrivePickup);
router.patch('/drives/:id/complete', donorOrCommunityRep, patchDriveComplete);

// Individual Donor "Celebrate with Purpose" occasions — strictly DONOR only
router.get('/occasions', donorOnly, getMyOccasions);
router.post('/occasions', donorOnly, postOccasionRequest);

export default router;
