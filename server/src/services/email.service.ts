import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { AppError } from '../middleware/error.middleware';

export interface OutboundEmailPayload {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSendResult {
  delivered: boolean;
  provider: 'smtp' | 'resend' | 'dev-log';
  messageId?: string;
  acceptedRecipients?: string[];
}

function resolveActiveProvider(): 'smtp' | 'resend' | 'log' {
  if (env.EMAIL_PROVIDER === 'resend') return 'resend';
  if (env.EMAIL_PROVIDER === 'smtp') return 'smtp';
  if (env.EMAIL_PROVIDER === 'log') return 'log';

  if (env.RESEND_API_KEY) return 'resend';
  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) return 'smtp';
  return 'log';
}

async function sendViaResend(payload: OutboundEmailPayload): Promise<EmailSendResult> {
  if (!env.RESEND_API_KEY) {
    throw new AppError(
      'Resend email provider is selected but RESEND_API_KEY is missing',
      503,
      'EMAIL_PROVIDER_NOT_CONFIGURED'
    );
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [payload.to],
      ...(payload.replyTo ? { reply_to: payload.replyTo } : {}),
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    }),
  });

  if (!response.ok) {
    throw new AppError(
      'Unable to send verification email via configured email provider',
      502,
      'EMAIL_DELIVERY_FAILED'
    );
  }

  return { delivered: true, provider: 'resend' };
}

async function sendViaSmtp(payload: OutboundEmailPayload): Promise<EmailSendResult> {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    throw new AppError(
      'SMTP email provider is selected but SMTP credentials are incomplete',
      503,
      'EMAIL_PROVIDER_NOT_CONFIGURED'
    );
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  const info = await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: payload.to,
    ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  });

  const acceptedRecipient = info.accepted.some(
    (accepted) => String(accepted).toLowerCase() === payload.to.toLowerCase()
  );
  if (!acceptedRecipient) {
    throw new AppError(
      'SMTP server did not accept the configured recipient',
      502,
      'EMAIL_RECIPIENT_NOT_ACCEPTED'
    );
  }

  return {
    delivered: true,
    provider: 'smtp',
    messageId: info.messageId,
    acceptedRecipients: info.accepted.map((recipient) => String(recipient)),
  };
}

export const emailDeliveryStore = {
  async sendEmail(payload: OutboundEmailPayload): Promise<EmailSendResult> {
    const provider = resolveActiveProvider();
    if (provider === 'resend') {
      return sendViaResend(payload);
    }
    if (provider === 'smtp') {
      return sendViaSmtp(payload);
    }

    if (env.NODE_ENV === 'production') {
      throw new AppError(
        'Email verification service is not configured for production delivery',
        503,
        'EMAIL_PROVIDER_NOT_CONFIGURED'
      );
    }

    if (env.NODE_ENV === 'development') {
      // Development fallback preview only; never logged in production or exposed via HTTP.
      console.info(
        `[HRIDAYA Email Dev Preview] To: ${payload.to} | Subject: ${payload.subject}\n${payload.text}`
      );
    }

    return { delivered: true, provider: 'dev-log' };
  },
};

export function isEmailProviderConfigured(): boolean {
  return resolveActiveProvider() !== 'log';
}
