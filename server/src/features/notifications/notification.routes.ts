import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.middleware';
import { AppError } from '../../middleware/error.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  listUserNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from './notification.service';

const listNotificationsQuerySchema = z.object({
  since: z.string().trim().optional(),
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const router = Router();

router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }
    const query = listNotificationsQuerySchema.parse(req.query);
    const data = await listUserNotifications({
      userId: req.user.id,
      since: query.since,
      unreadOnly: query.unreadOnly,
      limit: query.limit,
    });

    res.status(200).json({
      success: true,
      data,
    });
  })
);

router.patch(
  '/read-all',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }
    const markedCount = await markAllNotificationsAsRead(req.user.id);
    res.status(200).json({
      success: true,
      message: 'All notifications marked as read',
      data: { markedCount },
    });
  })
);

router.patch(
  '/:id/read',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }
    const notification = await markNotificationAsRead(
      req.user.id,
      String(req.params.id ?? '')
    );
    res.status(200).json({
      success: true,
      data: { notification },
    });
  })
);

export default router;
