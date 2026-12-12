import crypto from 'node:crypto';
import mongoose, { Types } from 'mongoose';
import { env } from '../config/env';
import { AppError } from '../middleware/error.middleware';
import {
  EmailVerification,
  type IEmailVerification,
} from '../models/emailVerification.model';
import { User, type UserRole } from '../models/user.model';
import { emailDeliveryStore } from './email.service';

const MAX_VERIFICATION_ATTEMPTS = 5;
const SEND_WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS_PER_WINDOW = 5;

function hashSecret(purpose: 'otp' | 'token', rawValue: string): string {
  return crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(`email-verification:${purpose}:${rawValue}`)
    .digest('hex');
}

function hashesEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolvePortalBaseUrl(role: UserRole): string {
  if (role === 'VERIFICATION_OFFICER') return env.FIELD_OFFICER_URL;
  if (role === 'ADMIN') return env.ADMIN_PORTAL_URL;
  return env.FRONTEND_URL;
}

export interface StoredVerificationRecord extends IEmailVerification {
  _id: Types.ObjectId;
}

export const emailVerificationStore = {
  isDbConnected(): boolean {
    return mongoose.connection.readyState === 1;
  },

  async findByUserId(userId: string): Promise<StoredVerificationRecord | null> {
    if (!this.isDbConnected() || !Types.ObjectId.isValid(userId)) {
      return null;
    }
    return EmailVerification.findOne({ userId: new Types.ObjectId(userId) })
      .select('+otpHash +tokenHash')
      .lean() as Promise<StoredVerificationRecord | null>;
  },

  async findByEmail(email: string): Promise<StoredVerificationRecord | null> {
    if (!this.isDbConnected()) return null;
    const normalizedEmail = email.toLowerCase().trim();
    const activeUser = await User.findOne({ email: normalizedEmail })
      .select('_id')
      .lean();
    if (activeUser?._id) {
      const userRecord = await EmailVerification.findOne({
        userId: activeUser._id,
        email: normalizedEmail,
      })
        .select('+otpHash +tokenHash')
        .sort({ lastSentAt: -1, _id: -1 })
        .lean();
      if (userRecord) {
        return userRecord as StoredVerificationRecord;
      }
    }
    return EmailVerification.findOne({ email: normalizedEmail })
      .select('+otpHash +tokenHash')
      .sort({ lastSentAt: -1, _id: -1 })
      .lean() as Promise<StoredVerificationRecord | null>;
  },

  async findByTokenHash(tokenHash: string): Promise<StoredVerificationRecord | null> {
    if (!this.isDbConnected()) return null;
    return EmailVerification.findOne({ tokenHash })
      .select('+otpHash +tokenHash')
      .lean() as Promise<StoredVerificationRecord | null>;
  },

  async upsertVerificationRecord(params: {
    userId: string;
    email: string;
    otpHash: string;
    tokenHash: string;
    expiresAt: Date;
    now: Date;
    sendWindowStart: Date;
    sendCountInWindow: number;
  }): Promise<void> {
    if (!this.isDbConnected()) return;
    const normalizedEmail = params.email.toLowerCase().trim();
    const userObjId = new Types.ObjectId(params.userId);
    await EmailVerification.deleteMany({
      email: normalizedEmail,
      userId: { $ne: userObjId },
    });
    await EmailVerification.findOneAndUpdate(
      { userId: userObjId },
      {
        $set: {
          email: normalizedEmail,
          otpHash: params.otpHash,
          tokenHash: params.tokenHash,
          expiresAt: params.expiresAt,
          usedAt: null,
          attemptCount: 0,
          lastSentAt: params.now,
          sendWindowStart: params.sendWindowStart,
          sendCountInWindow: params.sendCountInWindow,
        },
      },
      { upsert: true, new: true }
    );
  },

  async incrementAttemptCount(verificationId: Types.ObjectId): Promise<number> {
    if (!this.isDbConnected()) return 1;
    const updated = await EmailVerification.findByIdAndUpdate(
      verificationId,
      { $inc: { attemptCount: 1 } },
      { new: true }
    ).lean();
    return updated?.attemptCount ?? 1;
  },

  async consumeVerificationRecord(
    verificationId: Types.ObjectId,
    userId: Types.ObjectId,
    now: Date
  ): Promise<boolean> {
    if (!this.isDbConnected()) return true;
    const claimed = await EmailVerification.findOneAndUpdate(
      { _id: verificationId, usedAt: null },
      { $set: { usedAt: now } },
      { new: true }
    ).lean();
    if (!claimed) return false;

    await User.findByIdAndUpdate(userId, {
      $set: {
        emailVerified: true,
        emailOtpVerified: true,
        emailVerifiedAt: now,
      },
    });
    return true;
  },
};

export async function issueAndSendVerificationEmail(params: {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  isResend?: boolean;
}): Promise<{ expiresAt: Date; cooldownSeconds: number }> {
  const normalizedEmail = params.email.toLowerCase().trim();
  const now = new Date();
  const existing = await emailVerificationStore.findByUserId(params.userId);

  let sendWindowStart = now;
  let sendCountInWindow = 1;

  if (existing) {
    const cooldownMs = env.EMAIL_VERIFICATION_COOLDOWN_SECONDS * 1000;
    const elapsedSinceLast = now.getTime() - new Date(existing.lastSentAt).getTime();

    if (params.isResend && elapsedSinceLast < cooldownMs) {
      const waitSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedSinceLast) / 1000));
      throw new AppError(
        `Please wait ${waitSeconds} seconds before requesting another verification email.`,
        429,
        'EMAIL_VERIFICATION_RATE_LIMITED'
      );
    }

    const windowElapsed = now.getTime() - new Date(existing.sendWindowStart).getTime();
    if (windowElapsed < SEND_WINDOW_MS) {
      if (existing.sendCountInWindow >= MAX_SENDS_PER_WINDOW) {
        throw new AppError(
          'Too many verification emails requested. Please try again after 15 minutes.',
          429,
          'EMAIL_VERIFICATION_RATE_LIMITED'
        );
      }
      sendWindowStart = new Date(existing.sendWindowStart);
      sendCountInWindow = existing.sendCountInWindow + 1;
    }
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(
    now.getTime() + env.EMAIL_VERIFICATION_TTL_MINUTES * 60 * 1000
  );

  await emailVerificationStore.upsertVerificationRecord({
    userId: params.userId,
    email: normalizedEmail,
    otpHash: hashSecret('otp', otp),
    tokenHash: hashSecret('token', token),
    expiresAt,
    now,
    sendWindowStart,
    sendCountInWindow,
  });

  const portalBase = resolvePortalBaseUrl(params.role).replace(/\/$/, '');
  const verifyUrl = `${portalBase}/verify-email?email=${encodeURIComponent(normalizedEmail)}&token=${encodeURIComponent(token)}`;
  const safeName = escapeHtml(params.name || 'Friend');

  await emailDeliveryStore.sendEmail({
    to: normalizedEmail,
    subject: 'Verify your HRIDAYA account email',
    text: [
      `Hello ${params.name || 'Friend'},`,
      '',
      `Welcome to HRIDAYA — A Little From You.`,
      `Your 6-digit email verification code is: ${otp}`,
      `This code expires in ${env.EMAIL_VERIFICATION_TTL_MINUTES} minutes.`,
      '',
      `Or click this secure verification link:`,
      verifyUrl,
      '',
      `Note: This verifies your account email address only (separate from institutional approval).`,
    ].join('\n'),
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#FCF4EE;border:1px solid #EBD4C6;border-radius:16px;color:#2B1A12;">
        <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#B85F38;font-weight:700;margin:0 0 8px;">HRIDAYA — A Little From You</p>
        <h1 style="font-size:22px;margin:0 0 12px;">Verify your email address</h1>
        <p style="font-size:14px;line-height:1.5;margin:0 0 16px;">Hello ${safeName}, enter the 6-digit code below or click the verification button to activate your HRIDAYA account.</p>
        <div style="background:#F6E8DF;border:1px solid #EBD4C6;border-radius:12px;padding:16px;text-align:center;margin:0 0 18px;">
          <span style="font-size:28px;font-weight:700;letter-spacing:0.22em;color:#3A2016;">${otp}</span>
          <p style="font-size:12px;color:#8A6A5C;margin:8px 0 0;">Expires in ${env.EMAIL_VERIFICATION_TTL_MINUTES} minutes</p>
        </div>
        <a href="${verifyUrl}" style="display:inline-block;background:#3A2016;color:#FCF4EE;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:999px;">Verify Email Address</a>
        <p style="font-size:12px;color:#8A6A5C;margin:18px 0 0;">Account email verification confirms your sign-in address and is separate from institution or restaurant partner review.</p>
      </div>
    `,
  });

  return {
    expiresAt,
    cooldownSeconds: env.EMAIL_VERIFICATION_COOLDOWN_SECONDS,
  };
}

export async function verifyEmailChallenge(params: {
  email?: string;
  otp?: string;
  token?: string;
}): Promise<{
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    emailVerified: boolean;
  };
}> {
  const tokenHash = params.token ? hashSecret('token', params.token.trim()) : null;
  const record = tokenHash
    ? await emailVerificationStore.findByTokenHash(tokenHash)
    : params.email
      ? await emailVerificationStore.findByEmail(params.email)
      : null;

  if (!record) {
    throw new AppError(
      'Invalid or expired verification request. Please request a new code.',
      400,
      'INVALID_VERIFICATION_CODE'
    );
  }

  const user = await User.findById(record.userId);
  if (!user || !user.isActive) {
    throw new AppError('Account not found or inactive', 404);
  }

  if (
    (user.emailVerified === true &&
      (user.authProvider !== 'GOOGLE' || user.emailOtpVerified === true)) ||
    record.usedAt
  ) {
    throw new AppError(
      'This verification code has already been used or your email is already verified.',
      400,
      'EMAIL_VERIFICATION_USED'
    );
  }

  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    throw new AppError(
      'Your verification code has expired. Please request a new code.',
      400,
      'EMAIL_VERIFICATION_EXPIRED'
    );
  }

  if (record.attemptCount >= MAX_VERIFICATION_ATTEMPTS) {
    throw new AppError(
      'Too many invalid attempts. Please request a new verification code.',
      429,
      'EMAIL_VERIFICATION_ATTEMPTS_EXCEEDED'
    );
  }

  let matched = false;
  if (tokenHash && hashesEqual(record.tokenHash, tokenHash)) {
    matched = true;
  } else if (params.otp) {
    const candidateOtpHash = hashSecret('otp', params.otp.trim());
    matched = hashesEqual(record.otpHash, candidateOtpHash);
  }

  if (!matched) {
    const nextAttempts = await emailVerificationStore.incrementAttemptCount(record._id);
    if (nextAttempts >= MAX_VERIFICATION_ATTEMPTS) {
      throw new AppError(
        'Too many invalid attempts. Please request a new verification code.',
        429,
        'EMAIL_VERIFICATION_ATTEMPTS_EXCEEDED'
      );
    }
    throw new AppError(
      'Invalid verification code. Please check the 6-digit code and try again.',
      400,
      'INVALID_VERIFICATION_CODE'
    );
  }

  const now = new Date();
  const consumed = await emailVerificationStore.consumeVerificationRecord(
    record._id,
    user._id,
    now
  );
  if (!consumed) {
    throw new AppError(
      'This verification code has already been used.',
      400,
      'EMAIL_VERIFICATION_USED'
    );
  }

  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: true,
    },
  };
}

export async function resendVerificationChallenge(emailInput: string): Promise<{
  email: string;
  cooldownSeconds: number;
}> {
  const normalizedEmail = emailInput.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user || !user.isActive) {
    throw new AppError(
      'No pending registration was found for this email address.',
      404,
      'USER_NOT_FOUND'
    );
  }

  if (user.emailVerified !== false) {
    throw new AppError(
      'This email address is already verified. Please sign in.',
      400,
      'EMAIL_ALREADY_VERIFIED'
    );
  }

  const result = await issueAndSendVerificationEmail({
    userId: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    isResend: true,
  });

  return {
    email: user.email,
    cooldownSeconds: result.cooldownSeconds,
  };
}
