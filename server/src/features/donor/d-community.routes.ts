import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  getCommunities,
  getCommunityById,
  getCommunityDonationsController,
  getMyCommunities,
  joinCommunity,
  patchCommunityMember,
  postCommunity,
} from './d-donor.controller';

const router = Router();

router.use(authenticate, authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'));

router.get('/', getCommunities);
router.get('/my', getMyCommunities);
router.get('/:id', getCommunityById);
router.post('/', postCommunity);
router.post('/:id/join', joinCommunity);
router.patch('/:id/members/:memberId', patchCommunityMember);
router.get('/:id/donations', getCommunityDonationsController);

export default router;
