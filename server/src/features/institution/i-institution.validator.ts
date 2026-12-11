import { Types } from 'mongoose';
import { z } from 'zod';
import {
  INSTITUTION_DOCUMENT_CATEGORIES,
  INSTITUTION_TYPES,
} from '../../models/institution.model';
import { INDIAN_PHONE_REGEX } from '../../validators/auth.validator';

export const INDIAN_POSTAL_CODE_REGEX = /^[1-9]\d{5}$/;
export const REGISTRATION_NUMBER_REGEX = /^[A-Za-z0-9][A-Za-z0-9\s/-]{2,59}$/;

const FORBIDDEN_CLIENT_FIELDS = [
  'verificationStatus',
  'verificationTracking',
  'userId',
  'representativeId',
  'representatives',
  'isActive',
  'documents',
] as const;

export const documentCategorySchema = z.enum(INSTITUTION_DOCUMENT_CATEGORIES, {
  errorMap: () => ({
    message:
      'Document category must be REGISTRATION_CERTIFICATE, ADDRESS_PROOF, REPRESENTATIVE_AUTHORIZATION, or SUPPORTING',
  }),
});

export const documentIdParamSchema = z
  .string({ required_error: 'Document ID is required' })
  .trim()
  .refine((value) => Types.ObjectId.isValid(value), 'Invalid document identifier');

const addressSchema = z
  .object({
    street: z
      .string({ required_error: 'Full street address is required' })
      .trim()
      .min(5, 'Full address must be at least 5 characters')
      .max(250, 'Full address cannot exceed 250 characters'),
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
    postalCode: z
      .string({ required_error: 'Postal code is required' })
      .trim()
      .regex(INDIAN_POSTAL_CODE_REGEX, 'Postal code must be a valid 6-digit Indian PIN code'),
    country: z
      .string()
      .trim()
      .min(2, 'Country is required')
      .max(80, 'Country cannot exceed 80 characters')
      .optional(),
  })
  .strict();

const institutionLocationSchema = z
  .object({
    area: z.string().trim().min(1).max(120).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
  })
  .strict()
  .refine(
    (loc) =>
      (loc.latitude === undefined && loc.longitude === undefined) ||
      (typeof loc.latitude === 'number' &&
        Number.isFinite(loc.latitude) &&
        typeof loc.longitude === 'number' &&
        Number.isFinite(loc.longitude) &&
        !(loc.latitude === 0 && loc.longitude === 0)),
    'Valid latitude and longitude coordinates must be provided together'
  );

const institutionPayloadSchema = z
  .object({
    name: z
      .string({ required_error: 'Institution name is required' })
      .trim()
      .min(2, 'Institution name must be at least 2 characters')
      .max(150, 'Institution name cannot exceed 150 characters'),
    institutionType: z.enum(INSTITUTION_TYPES, {
      errorMap: () => ({
        message: 'Institution type must be ORPHANAGE or OLD_AGE_HOME',
      }),
    }),
    registrationNumber: z
      .string({ required_error: 'Government registration number is required' })
      .trim()
      .transform((value) => value.toUpperCase())
      .refine(
        (value) => REGISTRATION_NUMBER_REGEX.test(value),
        'Government registration number must be 3–60 valid characters (letters, numbers, spaces, /, -)'
      ),
    contactEmail: z
      .string({ required_error: 'Institution email is required' })
      .trim()
      .toLowerCase()
      .email('Please provide a valid institution email address'),
    contactPhone: z
      .string({ required_error: 'Institution phone number is required' })
      .trim()
      .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian institution phone number'),
    description: z
      .string()
      .trim()
      .max(1000, 'Institution description cannot exceed 1000 characters')
      .optional(),
    residentCapacity: z
      .number({
        required_error: 'Number of residents / capacity is required',
        invalid_type_error: 'Resident capacity must be a number',
      })
      .int('Resident capacity must be a whole number')
      .min(1, 'Resident capacity must be at least 1')
      .max(10000, 'Resident capacity cannot exceed 10,000'),
    address: addressSchema,
    location: institutionLocationSchema.optional(),
    representativeDesignation: z
      .string({ required_error: 'Representative designation is required' })
      .trim()
      .min(2, 'Designation must be at least 2 characters')
      .max(100, 'Designation cannot exceed 100 characters'),
    representativeContactPhone: z
      .string()
      .trim()
      .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian representative phone number')
      .optional(),
    documentIds: z
      .array(documentIdParamSchema, {
        required_error: 'Required verification documents must be uploaded before submission',
      })
      .min(3, 'All three required verification documents must be uploaded')
      .max(10, 'Maximum 10 verification documents allowed per application')
      .transform((ids) => Array.from(new Set(ids))),
    declarationAccepted: z.literal(true, {
      errorMap: () => ({
        message: 'You must accept the authorization declaration before submitting',
      }),
    }),
  })
  .strict();

export const createInstitutionApplicationSchema = institutionPayloadSchema;

export function parseCreateInstitutionApplication(rawBody: unknown) {
  if (typeof rawBody === 'object' && rawBody !== null && !Array.isArray(rawBody)) {
    const record = rawBody as Record<string, unknown>;
    const forbiddenIssues: z.ZodIssue[] = [];

    for (const field of FORBIDDEN_CLIENT_FIELDS) {
      if (field in record && record[field] !== undefined) {
        forbiddenIssues.push({
          code: z.ZodIssueCode.custom,
          path: [field],
          message:
            field === 'verificationStatus'
              ? 'Verification status is controlled by the server and cannot be self-approved'
              : `Field '${field}' cannot be supplied by the client`,
        });
      }
    }

    if (forbiddenIssues.length > 0) {
      throw new z.ZodError(forbiddenIssues);
    }
  }

  return institutionPayloadSchema.parse(rawBody);
}

const FORBIDDEN_PROFILE_FIELDS = [
  'verificationStatus',
  'verificationTracking',
  'registrationNumber',
  'institutionType',
  'documents',
  'representatives',
  'isActive',
  'name',
  'address',
] as const;

const updateInstitutionProfileSchema = z
  .object({
    description: z
      .string()
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(1000, 'Description cannot exceed 1000 characters')
      .optional(),
    contactEmail: z
      .string()
      .trim()
      .toLowerCase()
      .email('Please provide a valid institution email address')
      .optional(),
    contactPhone: z
      .string()
      .trim()
      .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian institution phone number')
      .optional(),
    residentCapacity: z
      .number({ invalid_type_error: 'Resident capacity must be a number' })
      .int('Resident capacity must be a whole number')
      .min(1, 'Resident capacity must be at least 1')
      .max(10000, 'Resident capacity cannot exceed 10,000')
      .optional(),
    representativeDesignation: z
      .string()
      .trim()
      .min(2, 'Designation must be at least 2 characters')
      .max(100, 'Designation cannot exceed 100 characters')
      .optional(),
    representativeContactPhone: z
      .string()
      .trim()
      .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian representative phone number')
      .optional(),
    location: institutionLocationSchema.optional(),
  })
  .strict()
  .refine(
    (payload) => Object.values(payload).some((val) => val !== undefined),
    'At least one editable profile field must be provided'
  );

export type UpdateInstitutionProfileInput = z.infer<
  typeof updateInstitutionProfileSchema
>;

export function parseUpdateInstitutionProfileInput(
  rawBody: unknown
): UpdateInstitutionProfileInput {
  if (typeof rawBody === 'object' && rawBody !== null && !Array.isArray(rawBody)) {
    const record = rawBody as Record<string, unknown>;
    const forbiddenIssues: z.ZodIssue[] = [];

    for (const field of FORBIDDEN_PROFILE_FIELDS) {
      if (field in record && record[field] !== undefined) {
        forbiddenIssues.push({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: `${field} cannot be modified through operational profile settings`,
        });
      }
    }

    if (forbiddenIssues.length > 0) {
      throw new z.ZodError(forbiddenIssues);
    }
  }

  return updateInstitutionProfileSchema.parse(rawBody ?? {});
}

const requestVisitRescheduleSchema = z
  .object({
    preferredDate: z
      .string({ required_error: 'Preferred visit date is required' })
      .trim()
      .refine((value) => !Number.isNaN(new Date(value).getTime()), 'Invalid preferred visit date')
      .transform((value) => new Date(value)),
    preferredTime: z
      .string({ required_error: 'Preferred time window is required' })
      .trim()
      .min(2, 'Preferred time window must be at least 2 characters')
      .max(60, 'Preferred time window cannot exceed 60 characters'),
    reason: z
      .string({ required_error: 'Reason for rescheduling is required' })
      .trim()
      .min(5, 'Please share a brief reason (at least 5 characters)')
      .max(500, 'Reschedule reason cannot exceed 500 characters'),
  })
  .strict();

export type RequestVisitRescheduleInput = z.infer<
  typeof requestVisitRescheduleSchema
>;

export function parseRequestVisitRescheduleInput(
  rawBody: unknown
): RequestVisitRescheduleInput {
  return requestVisitRescheduleSchema.parse(rawBody ?? {});
}
