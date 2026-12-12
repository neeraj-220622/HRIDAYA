import { Types } from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import { User } from '../../models/user.model';
import { createNotificationSafe } from '../notifications/notification.service';
import {
  SUPPORT_TICKET_STATUSES,
  SupportTicket,
  type SupportTicketDocument,
  type SupportTicketStatus,
} from './support.model';

export interface SafeSupportTicketDto {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  category: string;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminNotes: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

function serializeTicket(doc: SupportTicketDocument): SafeSupportTicketDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    userName: doc.userName,
    userEmail: doc.userEmail,
    userRole: doc.userRole,
    category: doc.category,
    subject: doc.subject,
    message: doc.message,
    status: doc.status,
    adminNotes: doc.adminNotes ?? null,
    resolvedAt: doc.resolvedAt ? new Date(doc.resolvedAt).toISOString() : null,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

export async function createSupportTicket(params: {
  userId: string;
  category: string;
  subject: string;
  message: string;
}): Promise<SafeSupportTicketDto> {
  if (!Types.ObjectId.isValid(params.userId)) {
    throw new AppError('Invalid authenticated user identifier', 401);
  }
  const user = await User.findById(params.userId).select('name email role isActive').lean();
  if (!user || !user.isActive) {
    throw new AppError('Authenticated account not found or inactive', 401);
  }

  const created = await SupportTicket.create({
    userId: new Types.ObjectId(params.userId),
    userName: user.name,
    userEmail: user.email,
    userRole: user.role,
    category: params.category.trim(),
    subject: params.subject.trim(),
    message: params.message.trim(),
    status: 'OPEN',
  });

  if (user.role !== 'ADMIN') {
    try {
      const admins = await User.find({ role: 'ADMIN', isActive: true })
        .select('_id')
        .limit(10)
        .lean();
      for (const admin of admins) {
        await createNotificationSafe({
          recipientUserId: admin._id.toString(),
          eventKey: `support-new-${created._id.toString()}-${admin._id.toString()}`,
          eventType: 'SUPPORT_TICKET_SUBMITTED',
          toastType: 'INFO',
          title: `New support request (${user.role})`,
          message: `${user.name}: ${created.subject}`,
          destinationPath: '/settings',
        });
      }
    } catch {
      // Notification failure never blocks ticket persistence
    }
  }

  return serializeTicket(created);
}

export async function listMySupportTickets(
  userId: string
): Promise<SafeSupportTicketDto[]> {
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid authenticated user identifier', 401);
  }
  const rows = await SupportTicket.find({ userId: new Types.ObjectId(userId) })
    .sort({ createdAt: -1 })
    .limit(25);
  return rows.map(serializeTicket);
}

export async function listAllSupportTicketsForAdmin(): Promise<SafeSupportTicketDto[]> {
  const rows = await SupportTicket.find({}).sort({ createdAt: -1 }).limit(50);
  return rows.map(serializeTicket);
}

export async function updateSupportTicketByAdmin(params: {
  ticketId: string;
  status: SupportTicketStatus;
  adminNotes?: string;
}): Promise<SafeSupportTicketDto> {
  if (!Types.ObjectId.isValid(params.ticketId)) {
    throw new AppError('Invalid support ticket identifier', 400);
  }
  if (!SUPPORT_TICKET_STATUSES.includes(params.status)) {
    throw new AppError('Invalid support ticket status', 400);
  }

  const now = new Date();
  const updated = await SupportTicket.findByIdAndUpdate(
    params.ticketId,
    {
      $set: {
        status: params.status,
        ...(params.adminNotes !== undefined ? { adminNotes: params.adminNotes.trim() || null } : {}),
        ...(params.status === 'RESOLVED' ? { resolvedAt: now } : { resolvedAt: null }),
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError('Support ticket not found', 404);
  }

  await createNotificationSafe({
    recipientUserId: updated.userId.toString(),
    eventKey: `support-upd-${updated._id.toString()}-${updated.status}-${now.getTime()}`,
    eventType: 'SUPPORT_TICKET_UPDATED',
    toastType: updated.status === 'RESOLVED' ? 'SUCCESS' : 'INFO',
    title: `Support request ${updated.status === 'RESOLVED' ? 'resolved' : 'updated'}`,
    message: `${updated.subject}${updated.adminNotes ? ` — ${updated.adminNotes}` : ''}`,
    destinationPath: '/',
  });

  return serializeTicket(updated);
}
