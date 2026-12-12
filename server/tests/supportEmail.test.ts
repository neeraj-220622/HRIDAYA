import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { Types } from 'mongoose';
import { env } from '../src/config/env';
import { emailDeliveryStore, type OutboundEmailPayload } from '../src/services/email.service';
import { User } from '../src/models/user.model';
import { SupportTicket, type SupportTicketDocument } from '../src/features/support/support.model';
import { createSupportTicket } from '../src/features/support/support.service';

const registeredUser = {
  _id: new Types.ObjectId(),
  name: 'Support User',
  email: 'registered@example.com',
  role: 'DONOR' as const,
  isActive: true,
};

function mockSupportStorage() {
  let createdTicket: SupportTicketDocument | null = null;
  let updateFilter: Record<string, unknown> | undefined;
  let updateValues: Record<string, unknown> | undefined;

  mock.method(User, 'findById', () => ({
    select: () => ({ lean: async () => registeredUser }),
  }));
  mock.method(User, 'find', () => ({
    select() { return this; },
    limit() { return this; },
    lean: async () => [],
  }));
  mock.method(SupportTicket, 'create', async (input: Record<string, unknown>) => {
    const now = new Date('2026-12-12T10:30:00.000Z');
    createdTicket = {
      ...input,
      _id: new Types.ObjectId(),
      userId: registeredUser._id,
      userName: registeredUser.name,
      userEmail: registeredUser.email,
      userRole: registeredUser.role,
      status: 'OPEN',
      emailNotificationStatus: 'PENDING',
      emailNotificationErrorCode: null,
      emailNotificationAttemptedAt: null,
      createdAt: now,
      updatedAt: now,
      adminNotes: null,
      resolvedAt: null,
    } as unknown as SupportTicketDocument;
    return createdTicket;
  });
  mock.method(SupportTicket, 'updateOne', async (filter, update) => {
    updateFilter = filter as Record<string, unknown>;
    updateValues = (update as { $set: Record<string, unknown> }).$set;
    return { acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0, upsertedId: null };
  });

  return {
    getCreatedTicket: () => createdTicket,
    getUpdate: () => ({ filter: updateFilter, values: updateValues }),
  };
}

test('support notification uses the configured recipient and registered Reply-To with ticket details', async () => {
  let payload: OutboundEmailPayload | undefined;
  const storage = mockSupportStorage();
  mock.method(emailDeliveryStore, 'sendEmail', async (email) => {
    payload = email;
    return { delivered: true, provider: 'smtp' as const };
  });

  try {
    const ticket = await createSupportTicket({
      userId: registeredUser._id.toString(),
      category: 'Account & Email Issues',
      subject: 'Need help with my account',
      message: 'Please help with <script>alert("x")</script> on my account.',
      email: 'attacker@example.com',
    } as Parameters<typeof createSupportTicket>[0]);

    assert.equal(env.SUPPORT_EMAIL, 'Hridayasupport@gmail.com');
    assert.equal(payload?.to, env.SUPPORT_EMAIL);
    assert.equal(payload?.replyTo, registeredUser.email);
    assert.equal(payload?.subject, 'HRIDAYA Support — New Query');
    assert.ok(payload?.text.includes(ticket.id));
    assert.ok(payload?.text.includes(registeredUser.name));
    assert.ok(payload?.text.includes(registeredUser.email));
    assert.ok(payload?.text.includes('Need help with my account'));
    assert.ok(payload?.text.includes('Please help with <script>'));
    assert.ok(payload?.text.includes('2026-12-12T10:30:00.000Z'));
    assert.ok(payload?.html.includes('&lt;script&gt;'));
    assert.ok(!payload?.html.includes('<script>'));
    assert.equal(ticket.emailNotificationStatus, 'SENT');
    assert.equal(storage.getUpdate().values?.emailNotificationStatus, 'SENT');
    assert.equal(storage.getUpdate().filter?._id, storage.getCreatedTicket()?._id);
  } finally {
    mock.restoreAll();
  }
});

test('support email failure preserves the ticket and records a diagnostic status', async () => {
  const storage = mockSupportStorage();
  mock.method(emailDeliveryStore, 'sendEmail', async () => {
    throw Object.assign(new Error('provider authentication failed'), { code: 'EAUTH' });
  });

  try {
    const ticket = await createSupportTicket({
      userId: registeredUser._id.toString(),
      category: 'Account & Email Issues',
      subject: 'Notification failure handling',
      message: 'Please keep this ticket even if email delivery fails.',
    });

    assert.ok(storage.getCreatedTicket());
    assert.equal(ticket.emailNotificationStatus, 'FAILED');
    assert.equal(storage.getUpdate().values?.emailNotificationStatus, 'FAILED');
    assert.equal(storage.getUpdate().values?.emailNotificationErrorCode, 'EAUTH');
    assert.ok(storage.getUpdate().values?.emailNotificationAttemptedAt instanceof Date);
  } finally {
    mock.restoreAll();
  }
});

test('development log-only email mode is reported as unconfirmed delivery', async () => {
  const storage = mockSupportStorage();
  mock.method(emailDeliveryStore, 'sendEmail', async () => ({
    delivered: true,
    provider: 'dev-log' as const,
  }));

  try {
    const ticket = await createSupportTicket({
      userId: registeredUser._id.toString(),
      category: 'Account & Email Issues',
      subject: 'Development delivery status',
      message: 'A development preview is not a delivered email.',
    });

    assert.ok(storage.getCreatedTicket());
    assert.equal(ticket.emailNotificationStatus, 'FAILED');
    assert.equal(storage.getUpdate().values?.emailNotificationErrorCode, 'EMAIL_DELIVERY_UNCONFIRMED');
  } finally {
    mock.restoreAll();
  }
});
