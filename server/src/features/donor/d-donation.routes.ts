import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  confirmReceipt,
  getDonationByIdController,
  getMyDonations,
  submitDonation,
  updateDonationDelivery,
} from './d-donor.controller';

const router = Router();

router.use(authenticate, authorizeRoles('DONOR', 'COMMUNITY_REPRESENTATIVE'));

router.post('/', submitDonation);
router.get('/my', getMyDonations);
router.get('/:id', getDonationByIdController);
router.patch('/:id/delivery', updateDonationDelivery);
router.patch('/:id/receipt', confirmReceipt);

export default router;
