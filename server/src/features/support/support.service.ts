import { Types } from 'mongoose';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { User } from '../../models/user.model';
import { emailDeliveryStore } from '../../services/email.service';
import { createNotificationSafe } from '../notifications/notification.service';
import {
  SUPPORT_TICKET_STATUSES,
  SupportTicket,
  type SupportEmailNotificationStatus,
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
  emailNotificationStatus: SupportEmailNotificationStatus;
  emailNotificationAttemptedAt: string | null;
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
    emailNotificationStatus:
      doc.emailNotificationStatus ?? 'PENDING',
    emailNotificationAttemptedAt: doc.emailNotificationAttemptedAt
      ? new Date(doc.emailNotificationAttemptedAt).toISOString()
      : null,
    adminNotes: doc.adminNotes ?? null,
    resolvedAt: doc.resolvedAt ? new Date(doc.resolvedAt).toISOString() : null,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getEmailFailureCode(error: unknown): string {
  if (error instanceof AppError && error.code) return error.code;
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && /^[A-Z0-9_]{1,48}$/.test(code)) return code;
  }
  return 'EMAIL_DELIVERY_FAILED';
}

function getSafeEmailFailureDetails(error: unknown): {
  name: string;
  code: string;
  responseCode: number | null;
  command: string | null;
  message: string;
} {
  const record = error && typeof error === 'object'
    ? error as { name?: unknown; code?: unknown; responseCode?: unknown; command?: unknown; message?: unknown }
    : {};
  const redact = (value: unknown): string => String(value ?? '')
    .replace(env.SMTP_USER ?? '\u0000', '[redacted]')
    .replace(env.SMTP_PASS ?? '\u0000', '[redacted]')
    .replace(env.RESEND_API_KEY ?? '\u0000', '[redacted]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .slice(0, 240);

  return {
    name: redact(record.name || 'Error'),
    code: getEmailFailureCode(error),
    responseCode: typeof record.responseCode === 'number' ? record.responseCode : null,
    command: typeof record.command === 'string' ? redact(record.command) : null,
    message: redact(record.message || 'Email provider rejected or failed the request'),
  };
}

function isValidReplyAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function notifySupportMailbox(
  ticket: SupportTicketDocument
): Promise<{
  status: SupportEmailNotificationStatus;
  attemptedAt: Date;
  errorCode: string | null;
}> {
  const attemptedAt = new Date();
  let status: SupportEmailNotificationStatus = 'FAILED';
  let errorCode: string | null = null;
  const submittedAt = new Date(ticket.createdAt).toISOString();

  try {
    const result = await emailDeliveryStore.sendEmail({
      to: env.SUPPORT_EMAIL,
      ...(isValidReplyAddress(ticket.userEmail) ? { replyTo: ticket.userEmail } : {}),
      subject: 'HRIDAYA Support — New Query',
      text: [
        'A user submitted a support request.',
        '',
        `Ticket ID: ${ticket._id.toString()}`,
        `Name: ${ticket.userName}`,
        `Registered email: ${ticket.userEmail}`,
        `Role: ${ticket.userRole}`,
        `Category: ${ticket.category}`,
        `Subject: ${ticket.subject}`,
        `Submitted: ${submittedAt}`,
        '',
        'Query:',
        ticket.message,
      ].join('\n'),
      html: `
        <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;padding:24px;color:#222;line-height:1.5;">
          <h1 style="font-size:20px;margin:0 0 16px;">New HRIDAYA support request</h1>
          <dl style="margin:0 0 20px;">
            <dt style="font-weight:700;">Ticket ID</dt><dd style="margin:0 0 10px;">${escapeEmailHtml(ticket._id.toString())}</dd>
            <dt style="font-weight:700;">Name</dt><dd style="margin:0 0 10px;">${escapeEmailHtml(ticket.userName)}</dd>
            <dt style="font-weight:700;">Registered email</dt><dd style="margin:0 0 10px;">${escapeEmailHtml(ticket.userEmail)}</dd>
            <dt style="font-weight:700;">Role</dt><dd style="margin:0 0 10px;">${escapeEmailHtml(ticket.userRole)}</dd>
            <dt style="font-weight:700;">Category</dt><dd style="margin:0 0 10px;">${escapeEmailHtml(ticket.category)}</dd>
            <dt style="font-weight:700;">Subject</dt><dd style="margin:0 0 10px;">${escapeEmailHtml(ticket.subject)}</dd>
            <dt style="font-weight:700;">Submitted</dt><dd style="margin:0 0 10px;">${escapeEmailHtml(submittedAt)}</dd>
          </dl>
          <h2 style="font-size:16px;margin:0 0 8px;">Query</h2>
          <p style="white-space:pre-wrap;margin:0;">${escapeEmailHtml(ticket.message)}</p>
        </div>
      `,
    });

    if (!result.delivered || result.provider === 'dev-log') {
      throw new AppError(
        'Support email was not accepted by a configured delivery provider',
        503,
        'EMAIL_DELIVERY_UNCONFIRMED'
      );
    }
    status = 'SENT';
  } catch (error) {
    errorCode = getEmailFailureCode(error);
    console.error('[Support Email] Delivery failed', {
      ticketId: ticket._id.toString(),
      ...getSafeEmailFailureDetails(error),
    });
  }

  try {
    const update = await SupportTicket.updateOne(
      { _id: ticket._id },
      {
        $set: {
          emailNotificationStatus: status,
          emailNotificationErrorCode: errorCode,
          emailNotificationAttemptedAt: attemptedAt,
        },
      }
    );
    if (update.matchedCount !== 1) {
      status = 'PENDING';
      console.error('[Support Email] Could not match persisted ticket when saving notification outcome', {
        ticketId: ticket._id.toString(),
        code: 'SUPPORT_TICKET_STATUS_NOT_PERSISTED',
      });
    }
  } catch (error) {
    status = 'PENDING';
    console.error('[Support Email] Could not save notification outcome', {
      ticketId: ticket._id.toString(),
      ...getSafeEmailFailureDetails(error),
    });
  }

  ticket.emailNotificationStatus = status;
  ticket.emailNotificationErrorCode = status === 'FAILED' ? errorCode : null;
  ticket.emailNotificationAttemptedAt = attemptedAt;
  return { status, attemptedAt, errorCode: status === 'FAILED' ? errorCode : null };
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

  await notifySupportMailbox(created);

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
