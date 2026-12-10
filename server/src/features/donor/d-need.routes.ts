import { Router } from 'express';
import { getNeedByIdController, getNeeds } from './d-donor.controller';

const router = Router();

router.get('/', getNeeds);
router.get('/:id', getNeedByIdController);

export default router;
