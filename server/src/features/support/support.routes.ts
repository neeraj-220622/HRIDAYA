import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { AppError } from '../../middleware/error.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { SUPPORT_TICKET_STATUSES } from './support.model';
import {
  createSupportTicket,
  listAllSupportTicketsForAdmin,
  listMySupportTickets,
  updateSupportTicketByAdmin,
} from './support.service';

const createTicketSchema = z.object({
  category: z.string().trim().min(2, 'Category is required').max(80),
  subject: z
    .string()
    .trim()
    .min(3, 'Subject must be at least 3 characters')
    .max(140)
    .refine((subject) => !/[\r\n]/.test(subject), 'Subject must be a single line'),
  message: z
    .string()
    .trim()
    .min(10, 'Please describe your issue in at least 10 characters')
    .max(1500),
});

const updateTicketSchema = z.object({
  status: z.enum(SUPPORT_TICKET_STATUSES),
  adminNotes: z.string().trim().max(500).optional(),
});

const router = Router();
router.use(authenticate);

router.post(
  '/tickets',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const input = createTicketSchema.parse(req.body);
    const ticket = await createSupportTicket({
      userId: req.user.id,
      ...input,
    });
    const emailConfirmed = ticket.emailNotificationStatus === 'SENT';
    res.status(201).json({
      success: true,
      message: emailConfirmed
        ? 'Support request submitted. Its notification was accepted by the configured email provider.'
        : 'Support request received, but its email notification could not be confirmed.',
      data: { ticket },
    });
  })
);

router.get(
  '/tickets/my',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const tickets = await listMySupportTickets(req.user.id);
    res.status(200).json({
      success: true,
      data: { tickets },
    });
  })
);

router.get(
  '/admin/tickets',
  authorizeRoles('ADMIN'),
  asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    const tickets = await listAllSupportTicketsForAdmin();
    res.status(200).json({
      success: true,
      data: { tickets },
    });
  })
);

router.patch(
  '/admin/tickets/:ticketId',
  authorizeRoles('ADMIN'),
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const input = updateTicketSchema.parse(req.body);
    const ticket = await updateSupportTicketByAdmin({
      ticketId: String(req.params.ticketId ?? ''),
      ...input,
    });
    res.status(200).json({
      success: true,
      message: 'Support ticket updated',
      data: { ticket },
    });
  })
);

export default router;
