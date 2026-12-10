import { Types } from 'mongoose';
import { z } from 'zod';
import { USER_ROLES } from '../../models/user.model';
import { INDIAN_PHONE_REGEX } from '../../validators/auth.validator';

export const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => Types.ObjectId.isValid(val), 'Invalid resource identifier');

export const assignOfficerSchema = z.object({
  officerId: objectIdSchema,
  scheduledVisitAt: z
    .string({ required_error: 'Scheduled visit date is required' })
    .trim()
    .min(1, 'Scheduled visit date is required')
    .refine(
      (val) => !Number.isNaN(new Date(val).getTime()),
      'Please provide a valid visit date'
    ),
  visitPurpose: z
    .enum(['INITIAL_VERIFICATION', 'REINSPECTION', 'CLARIFICATION'])
    .optional(),
  scheduledTimeSlot: z.string().trim().max(100).optional(),
  instructions: z.string().trim().max(1000).optional(),
});

export const institutionDecisionSchema = z.object({
  decision: z.enum([
    'APPROVED',
    'REJECTED',
    'CORRECTIONS_REQUIRED',
    'REINSPECTION_REQUESTED',
  ]),
  remarks: z
    .string({ required_error: 'Decision remarks are required' })
    .trim()
    .min(2, 'Enter decision remarks before confirming')
    .max(1000, 'Remarks cannot exceed 1000 characters'),
});

export const restaurantDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED', 'CORRECTIONS_REQUIRED']),
  remarks: z
    .string({ required_error: 'Decision remarks are required' })
    .trim()
    .min(2, 'Enter decision remarks before confirming')
    .max(1000, 'Remarks cannot exceed 1000 characters'),
});

export const createFieldOfficerSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(1, 'Officer name is required')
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
  assignedRegion: z
    .string({ required_error: 'Assigned region is required' })
    .trim()
    .min(1, 'Assigned region is required')
    .max(100, 'Assigned region cannot exceed 100 characters'),
});

export const reassignInspectionSchema = z.object({
  officerId: objectIdSchema,
  scheduledAt: z
    .string({ required_error: 'Scheduled visit date is required' })
    .trim()
    .min(1, 'Scheduled visit date is required')
    .refine(
      (val) => !Number.isNaN(new Date(val).getTime()),
      'Please provide a valid visit date'
    ),
});

export const listUsersQuerySchema = z.object({
  role: z.enum(USER_ROLES).optional(),
  search: z.string().trim().max(100).optional(),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive boolean is required' }),
});
