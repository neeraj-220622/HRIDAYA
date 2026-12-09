import { z } from 'zod';

export const PUBLIC_REGISTRATION_ROLES = [
  'DONOR',
  'COMMUNITY_REPRESENTATIVE',
  'RESTAURANT_REPRESENTATIVE',
  'INSTITUTION_REPRESENTATIVE',
] as const;

export const INDIAN_PHONE_REGEX = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;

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
  phone: z
    .string({ required_error: 'Phone number is required' })
    .trim()
    .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian mobile number'),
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
  phone: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian mobile number')
    .optional(),
  role: z
    .enum(PUBLIC_REGISTRATION_ROLES, {
      errorMap: () => ({
        message: 'Selected role is not permitted for public registration',
      }),
    })
    .optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;
