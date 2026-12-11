import { z } from 'zod';
import { OFFICER_EXPERIENCE_TYPES } from '../models/fieldOfficerProfile.model';
import { INDIAN_PHONE_REGEX } from './auth.validator';

const currentYear = new Date().getFullYear();

export const fieldOfficerRegisterSchema = z
  .object({
    fullName: z
      .string({ required_error: 'Full name is required' })
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters'),
    dateOfBirth: z
      .string({ required_error: 'Date of birth is required' })
      .trim()
      .refine((val) => {
        const parsed = new Date(val);
        if (Number.isNaN(parsed.getTime())) return false;
        const today = new Date();
        const age =
          today.getFullYear() -
          parsed.getFullYear() -
          (today < new Date(today.getFullYear(), parsed.getMonth(), parsed.getDate()) ? 1 : 0);
        return age >= 18 && parsed.getFullYear() >= 1940;
      }, 'Applicant must be at least 18 years old with a valid date of birth'),
    email: z
      .string({ required_error: 'Email address is required' })
      .trim()
      .toLowerCase()
      .email('Please provide a valid email address'),
    phone: z
      .string({ required_error: 'Mobile number is required' })
      .trim()
      .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian mobile number'),
    password: z
      .string({ required_error: 'Password is required' })
      .min(8, 'Password must be at least 8 characters long')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    confirmPassword: z
      .string({ required_error: 'Confirm password is required' })
      .min(1, 'Please confirm your password'),
    houseAndStreet: z
      .string({ required_error: 'House number and street are required' })
      .trim()
      .min(2, 'House number and street are required')
      .max(200, 'House number and street cannot exceed 200 characters'),
    city: z
      .string({ required_error: 'City is required' })
      .trim()
      .min(2, 'City is required')
      .max(100, 'City cannot exceed 100 characters'),
    district: z
      .string({ required_error: 'District is required' })
      .trim()
      .min(2, 'District is required')
      .max(100, 'District cannot exceed 100 characters'),
    state: z
      .string({ required_error: 'State is required' })
      .trim()
      .min(2, 'State is required')
      .max(100, 'State cannot exceed 100 characters'),
    pinCode: z
      .string({ required_error: 'PIN code is required' })
      .trim()
      .regex(/^\d{6}$/, 'PIN code must be a valid 6-digit code'),
    highestQualification: z
      .string({ required_error: 'Highest qualification is required' })
      .trim()
      .min(2, 'Highest qualification is required')
      .max(120, 'Highest qualification cannot exceed 120 characters'),
    institutionName: z
      .string({ required_error: 'Educational institution/university is required' })
      .trim()
      .min(2, 'Educational institution/university is required')
      .max(160, 'Educational institution/university cannot exceed 160 characters'),
    passingYear: z.coerce
      .number({ required_error: 'Passing year is required', invalid_type_error: 'Passing year must be a number' })
      .int('Passing year must be a whole year')
      .min(1950, 'Passing year must be 1950 or later')
      .max(currentYear, `Passing year cannot be later than ${currentYear}`),
    experienceType: z.enum(OFFICER_EXPERIENCE_TYPES, {
      errorMap: () => ({ message: 'Select either FRESHER or EXPERIENCED' }),
    }),
    totalYears: z.coerce
      .number({ invalid_type_error: 'Total years of experience must be a number' })
      .min(0, 'Total years of experience cannot be negative')
      .max(60, 'Total years of experience cannot exceed 60')
      .optional()
      .default(0),
    previousOrganisation: z
      .string()
      .trim()
      .max(160, 'Previous organisation cannot exceed 160 characters')
      .optional()
      .default(''),
    relevantExperienceSummary: z
      .string()
      .trim()
      .max(1000, 'Relevant experience description cannot exceed 1000 characters')
      .optional()
      .default(''),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }

    if (data.experienceType === 'EXPERIENCED') {
      if (data.totalYears <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['totalYears'],
          message: 'Total years of experience must be greater than 0 for experienced applicants',
        });
      }
      if (!data.previousOrganisation || data.previousOrganisation.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['previousOrganisation'],
          message: 'Previous organisation is required for experienced applicants',
        });
      }
      if (!data.relevantExperienceSummary || data.relevantExperienceSummary.trim().length < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['relevantExperienceSummary'],
          message: 'Please provide a brief description of relevant experience (at least 10 characters)',
        });
      }
    }
  });

export type FieldOfficerRegisterInput = z.infer<typeof fieldOfficerRegisterSchema>;
