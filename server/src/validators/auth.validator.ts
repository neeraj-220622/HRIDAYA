import { z } from 'zod';

export const PUBLIC_REGISTRATION_ROLES = [
  'DONOR',
  'COMMUNITY_REPRESENTATIVE',
  'RESTAURANT_REPRESENTATIVE',
  'INSTITUTION_REPRESENTATIVE',
] as const;

export const INDIAN_PHONE_REGEX = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;

const optionalPhoneField = z
  .preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z
      .string()
      .trim()
      .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian mobile number')
      .optional()
  );

export const registerSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name cannot exceed 100 characters'),
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  phone: optionalPhoneField,
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters long')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  role: z.enum(PUBLIC_REGISTRATION_ROLES, {
    errorMap: () => ({
      message: 'Selected role is not permitted for public registration',
    }),
  }),
});

export const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required'),
});

export const googleAuthSchema = z.object({
  credential: z
    .string({ required_error: 'Google credential is required' })
    .trim()
    .min(1, 'Google credential is required'),
  phone: optionalPhoneField,
  role: z
    .enum(PUBLIC_REGISTRATION_ROLES, {
      errorMap: () => ({
        message: 'Selected role is not permitted for public registration',
      }),
    })
    .optional(),
});

export const verifyEmailSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Please provide a valid email address')
      .optional(),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Verification code must be a 6-digit number')
      .optional(),
    token: z
      .string()
      .trim()
      .min(16, 'Invalid verification token')
      .max(256)
      .optional(),
    verificationToken: z
      .string()
      .trim()
      .min(16, 'Invalid verification session token')
      .max(2048)
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.token && (!data.email || !data.otp)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide either a verification token or email with a 6-digit code',
        path: ['otp'],
      });
    }
  });

export const resendVerificationSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;
