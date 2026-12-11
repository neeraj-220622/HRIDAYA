import { Router } from 'express';
import {
  getMe,
  googleAuth,
  login,
  register,
  registerRestaurant,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';
import { uploadRestaurantDocuments } from '../middleware/upload.middleware';

const router = Router();

router.post('/register', register);
router.post('/register/restaurant', uploadRestaurantDocuments, registerRestaurant);
router.post('/login', login);
router.post('/google', googleAuth);
router.get('/me', authenticate, getMe);

export default router;
