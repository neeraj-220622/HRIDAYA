import { Types } from 'mongoose';
import { z } from 'zod';
import {
  DIRECT_OFFER_CATEGORIES,
  DONATION_KINDS,
  DONOR_CONTRIBUTION_TYPES,
  DONOR_DELIVERY_METHODS,
} from '../../models/donation.model';
import { INSTITUTION_TYPES } from '../../models/institution.model';
import { NEED_UNITS, NEED_URGENCIES } from '../institution/i-need.model';
import { INDIAN_PHONE_REGEX } from '../../validators/auth.validator';
import { OCCASION_CATEGORIES } from './d-occasion.model';

const DONOR_FILTER_URGENCIES = [...NEED_URGENCIES, 'CRITICAL'] as const;

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => Types.ObjectId.isValid(val), 'Invalid identifier format');

const ACCEPTED_DOCUMENT_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

export const donorOnboardingSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name cannot exceed 100 characters'),
  dob: z
    .string({ required_error: 'Date of birth is required' })
    .trim()
    .refine((val) => {
      const date = new Date(`${val}T00:00:00`);
      if (Number.isNaN(date.getTime())) return false;
      const today = new Date();
      if (date > today) return false;
      const cutoff = new Date(
        today.getFullYear() - 18,
        today.getMonth(),
        today.getDate()
      );
      return date <= cutoff;
    }, 'Donor must be at least 18 years old'),
  phone: z
    .string({ required_error: 'Phone number is required' })
    .trim()
    .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian mobile number'),
  aadhaarNumber: z
    .string({ required_error: 'Aadhaar number is required' })
    .transform((val) => val.replace(/\D/g, ''))
    .refine((val) => /^\d{12}$/.test(val), 'Aadhaar number must be 12 digits'),
  documentFileName: z
    .string({ required_error: 'ID document file name is required' })
    .trim()
    .min(1, 'ID document file name is required')
    .max(255, 'File name is too long'),
  documentMimeType: z
    .string({ required_error: 'Document MIME type is required' })
    .trim()
    .toLowerCase()
    .refine(
      (val) => ACCEPTED_DOCUMENT_MIMES.has(val),
      'Document must be a PDF, JPG, JPEG, or PNG file'
    ),
  documentSizeBytes: z
    .number({ required_error: 'Document size is required' })
    .int()
    .min(1, 'Document cannot be empty')
    .max(5 * 1024 * 1024, 'Document size cannot exceed 5 MB'),
  address: z
    .string({ required_error: 'Residential address is required' })
    .trim()
    .min(10, 'Address must be at least 10 characters')
    .max(500, 'Address cannot exceed 500 characters'),
  city: z.string().trim().min(1).max(100).optional(),
  locationLabel: z.string().trim().min(1).max(150).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

const optionalQueryCoordinate = (min: number, max: number) =>
  z.preprocess((val) => {
    if (val === undefined || val === null || val === '') return undefined;
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : val;
  }, z.number().min(min).max(max).optional());

export const donorLocationQuerySchema = z.object({
  lat: optionalQueryCoordinate(-90, 90),
  lng: optionalQueryCoordinate(-180, 180),
});

export const donorLocationSchema = z
  .object({
    latitude: z
      .number({ required_error: 'Latitude is required' })
      .min(-90, 'Latitude must be between -90 and 90')
      .max(90, 'Latitude must be between -90 and 90'),
    longitude: z
      .number({ required_error: 'Longitude is required' })
      .min(-180, 'Longitude must be between -180 and 180')
      .max(180, 'Longitude must be between -180 and 180'),
    city: z.string().trim().min(1).max(100).optional(),
    locationLabel: z.string().trim().min(1).max(150).optional(),
  })
  .refine(
    (loc) => !(loc.latitude === 0 && loc.longitude === 0),
    'Valid coordinates cannot both be 0'
  );

export const NEARBY_RADIUS_OPTIONS = [5, 10, 25, 50] as const;
export type NearbyRadiusKm = (typeof NEARBY_RADIUS_OPTIONS)[number];
export const DEFAULT_NEARBY_RADIUS_KM: NearbyRadiusKm = 10;
export const MAX_NEARBY_RADIUS_KM: NearbyRadiusKm = 50;

export const nearbyInstitutionsQuerySchema = z
  .object({
    lat: optionalQueryCoordinate(-90, 90),
    lng: optionalQueryCoordinate(-180, 180),
    radiusKm: z
      .preprocess(
        (val) =>
          val === undefined || val === null || val === ''
            ? DEFAULT_NEARBY_RADIUS_KM
            : Number(val),
        z
          .number({ invalid_type_error: 'Radius must be 5, 10, 25, or 50 km' })
          .refine(
            (val): val is NearbyRadiusKm =>
              (NEARBY_RADIUS_OPTIONS as readonly number[]).includes(val),
            'Supported search radius options are 5, 10, 25, and 50 km'
          )
      )
      .default(DEFAULT_NEARBY_RADIUS_KM),
    institutionType: z.enum(INSTITUTION_TYPES).optional(),
    search: z.string().trim().max(120).optional(),
  })
  .superRefine((data, ctx) => {
    const hasLat = data.lat !== undefined;
    const hasLng = data.lng !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Both latitude and longitude must be provided together',
        path: ['lat'],
      });
    }
    if (hasLat && hasLng && data.lat === 0 && data.lng === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Valid coordinates cannot both be 0',
        path: ['lat'],
      });
    }
  });

export const listNeedsQuerySchema = z.object({
  category: z.string().trim().min(1).optional(),
  urgency: z.enum(DONOR_FILTER_URGENCIES).optional(),
  institutionType: z.enum(INSTITUTION_TYPES).optional(),
  occasion: z.enum(['true', 'false']).optional(),
  search: z.string().trim().optional(),
  city: z.string().trim().min(1).optional(),
  lat: optionalQueryCoordinate(-90, 90),
  lng: optionalQueryCoordinate(-180, 180),
});

export const listCommunitiesQuerySchema = z.object({
  search: z.string().trim().optional(),
  city: z.string().trim().min(1).optional(),
  area: z.string().trim().min(1).optional(),
});

const donationQuantitySchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val) : val),
  z
    .number({
      required_error: 'Quantity is required',
      invalid_type_error: 'Quantity must be a valid whole number',
    })
    .int('Quantity must be a whole number')
    .min(1, 'Quantity must be at least 1')
    .max(100000, 'Quantity cannot exceed 100,000')
);

const optionalTrimmedText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined));

export const createDonationSchema = z
  .object({
    donationKind: z.enum(DONATION_KINDS).optional().default('NEED_FULFILMENT'),
    needId: objectIdSchema.optional(),
    needItemId: objectIdSchema.optional(),
    institutionId: objectIdSchema.optional(),
    itemName: z
      .string()
      .trim()
      .min(2, 'Item name must be at least 2 characters')
      .max(120, 'Item name cannot exceed 120 characters')
      .optional(),
    category: z.enum(DIRECT_OFFER_CATEGORIES).optional(),
    unit: z.enum(NEED_UNITS).optional(),
    description: z
      .string()
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(1000, 'Description cannot exceed 1000 characters')
      .optional(),
    preferredDeliveryMethod: z.enum(DONOR_DELIVERY_METHODS).optional(),
    method: z.enum(DONOR_DELIVERY_METHODS).optional(),
    quantity: donationQuantitySchema,
    contributionType: z.enum(DONOR_CONTRIBUTION_TYPES).optional(),
    donationType: z.enum(DONOR_CONTRIBUTION_TYPES).optional(),
    communityId: objectIdSchema.optional(),
    note: optionalTrimmedText(300),
    idempotencyKey: optionalTrimmedText(128),
  })
  .transform((data) => {
    const resolvedKind = data.donationKind ?? 'NEED_FULFILMENT';
    const resolvedContributionType =
      data.contributionType ??
      data.donationType ??
      (resolvedKind === 'DIRECT_OFFER' ? 'INDIVIDUAL' : undefined);

    return {
      donationKind: resolvedKind,
      needId: data.needId,
      needItemId: data.needItemId,
      institutionId: data.institutionId,
      itemName: data.itemName,
      category: data.category,
      unit: data.unit,
      description: data.description,
      preferredDeliveryMethod: data.preferredDeliveryMethod ?? data.method,
      quantity: data.quantity,
      contributionType: resolvedContributionType!,
      communityId: data.communityId,
      note: data.note,
      idempotencyKey: data.idempotencyKey,
    };
  })
  .superRefine((data, ctx) => {
    if (data.donationKind === 'NEED_FULFILMENT') {
      if (!data.needId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Need selection is required for need fulfilment',
          path: ['needId'],
        });
      }
      if (!data.contributionType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Contribution type (INDIVIDUAL or COMMUNITY) is required',
          path: ['contributionType'],
        });
      }
    } else {
      if (data.needId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Direct donation offers must not specify a needId',
          path: ['needId'],
        });
      }
      if (!data.institutionId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Verified institution selection is required for direct donations',
          path: ['institutionId'],
        });
      }
      if (!data.itemName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Item name is required for direct donations',
          path: ['itemName'],
        });
      }
      if (!data.category) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Category is required for direct donations',
          path: ['category'],
        });
      }
      if (!data.unit) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Unit is required for direct donations',
          path: ['unit'],
        });
      }
      if (!data.description) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Description is required for direct donations',
          path: ['description'],
        });
      }
      if (!data.preferredDeliveryMethod) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Preferred pickup or delivery method is required',
          path: ['preferredDeliveryMethod'],
        });
      }
    }

    if (data.contributionType === 'COMMUNITY' && !data.communityId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Community selection is required for community donations',
        path: ['communityId'],
      });
    }
  });

export const scheduleDeliverySchema = z.object({
  method: z.enum(DONOR_DELIVERY_METHODS),
  scheduledDate: z
    .string({ required_error: 'Scheduled date is required' })
    .trim()
    .min(1, 'Scheduled date is required'),
  scheduledTimeSlot: z
    .string({ required_error: 'Time slot is required' })
    .trim()
    .min(1, 'Time slot is required'),
});

export const createCommunitySchema = z.object({
  name: z
    .string({ required_error: 'Community name is required' })
    .trim()
    .min(2, 'Community name must be at least 2 characters')
    .max(120, 'Community name cannot exceed 120 characters'),
  area: z
    .string({ required_error: 'Area is required' })
    .trim()
    .min(2, 'Area is required'),
  city: z
    .string({ required_error: 'City is required' })
    .trim()
    .min(2, 'City is required'),
  description: z
    .string({ required_error: 'Description is required' })
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(600, 'Description cannot exceed 600 characters'),
});

export const updateMembershipSchema = z.object({
  status: z.enum(['ACTIVE', 'REJECTED', 'REMOVED']),
  role: z.enum(['ADMIN', 'MEMBER']).optional(),
});

export const createDriveSchema = z.object({
  title: z.string().trim().min(2, 'Drive title is required').max(140),
  communityId: objectIdSchema,
  description: z.string().trim().min(5, 'Description is required').max(600),
  collectionPeriod: z.string().trim().min(2, 'Collection period is required'),
  collectionLocation: z
    .string()
    .trim()
    .min(2, 'Collection location is required'),
  itemCategories: z
    .array(z.string().trim().min(1))
    .min(1, 'Select at least one item category'),
  additionalNotes: z.string().trim().max(300).optional(),
  targetInstitutionId: objectIdSchema,
  targetItems: z.number().int().min(1).max(100000),
});

export const driveInventorySchema = z.object({
  addedItems: z.number().int().min(1).max(10000),
});

export const drivePickupSchema = z.object({
  scheduledDate: z.string().trim().min(1, 'Pickup date is required'),
  timeWindow: z.string().trim().min(1, 'Pickup time window is required'),
});

export const createOccasionSchema = z.object({
  occasionCategory: z.enum(OCCASION_CATEGORIES),
  title: z.string().trim().min(2, 'Occasion title is required').max(140),
  occasionDate: z.string().trim().min(1, 'Occasion date is required'),
  description: z.string().trim().max(800).default(''),
  contributionTypes: z.array(z.string().trim().min(1)).default([]),
  proposedActivities: z
    .array(z.string().trim().min(1))
    .default([])
    .refine(
      (activities) =>
        !activities.some((act) => act.toLowerCase().includes('cake cutting')),
      'Cake Cutting option has been retired from Special Occasions'
    ),
  itinerary: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        time: z.string().trim().min(1),
        activity: z.string().trim().min(1),
      })
    )
    .default([]),
  institutionId: objectIdSchema,
});

export type DonorLocationInput = z.infer<typeof donorLocationSchema>;
export type DonorLocationQueryInput = z.infer<typeof donorLocationQuerySchema>;
export type NearbyInstitutionsQueryInput = z.infer<typeof nearbyInstitutionsQuerySchema>;
export type ListNeedsQueryInput = z.infer<typeof listNeedsQuerySchema>;
export type ListCommunitiesQueryInput = z.infer<typeof listCommunitiesQuerySchema>;
export type DonorOnboardingInput = z.infer<typeof donorOnboardingSchema>;
export type CreateDonationInput = z.infer<typeof createDonationSchema>;
export type ScheduleDeliveryInput = z.infer<typeof scheduleDeliverySchema>;
export type CreateCommunityInput = z.infer<typeof createCommunitySchema>;
export type UpdateMembershipInput = z.infer<typeof updateMembershipSchema>;
export type CreateDriveInput = z.infer<typeof createDriveSchema>;
export type CreateOccasionInput = z.infer<typeof createOccasionSchema>;
