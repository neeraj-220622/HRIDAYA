import { Router, Request, Response } from 'express';
import { env, isDevTestModeEnabled } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  assertDevTestModeGuard,
  getDevTestAccountCatalog,
  seedIsolatedQaAccounts,
} from './dev-test.service';

const router = Router();

router.use((_req, _res, next) => {
  if (!isDevTestModeEnabled()) {
    next(new AppError('Endpoint not available', 404));
    return;
  }
  next();
});

router.get(
  '/status',
  asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    assertDevTestModeGuard();
    res.status(200).json({
      success: true,
      data: {
        enabled: true,
        environment: env.NODE_ENV,
        database: env.DEV_TEST_DB_NAME,
        passwordConfigured: Boolean(env.DEV_TEST_PASSWORD),
        accounts: getDevTestAccountCatalog(),
      },
    });
  })
);

router.post(
  '/seed',
  asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    const result = await seedIsolatedQaAccounts();
    res.status(200).json({
      success: true,
      message: 'Isolated QA test accounts ensured in test database.',
      data: result,
    });
  })
);

export default router;
