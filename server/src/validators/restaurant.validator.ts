import { z } from 'zod';
import {
  FSSAI_CATEGORIES,
  RESTAURANT_BUSINESS_TYPES,
} from '../models/restaurant.model';
import { INDIAN_PHONE_REGEX } from './auth.validator';

const PIN_CODE_REGEX = /^[1-9][0-9]{5}$/;
const FSSAI_NUMBER_REGEX = /^\d{14}$/;
const LANDLINE_REGEX = /^[0-9+\-\s()]{6,15}$/;

const optionalTrimmedString = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined));

export const restaurantDetailsSchema = z.object({
  restaurantName: z
    .string({ required_error: 'Restaurant name is required' })
    .trim()
    .min(1, 'Restaurant name is required')
    .max(150, 'Restaurant name cannot exceed 150 characters'),
  legalBusinessName: optionalTrimmedString,
  businessType: z.enum(RESTAURANT_BUSINESS_TYPES, {
    errorMap: () => ({ message: 'Invalid restaurant business type' }),
  }),
  ownerName: z
    .string({ required_error: 'Restaurant owner name is required' })
    .trim()
    .min(1, 'Restaurant owner name is required')
    .max(100, 'Owner name cannot exceed 100 characters'),
  yearEstablished: z
    .union([z.string(), z.number()])
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === null || String(val).trim() === '') {
        return undefined;
      }
      const num = Number(val);
      const currentYear = new Date().getFullYear();
      if (!Number.isInteger(num) || num < 1900 || num > currentYear) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Year established must be between 1900 and ${currentYear}`,
        });
        return z.NEVER;
      }
      return num;
    }),
  numberOfOutlets: z.coerce
    .number({ invalid_type_error: 'Number of outlets must be a number' })
    .int('Number of outlets must be a whole number')
    .min(1, 'At least 1 outlet is required')
    .max(1, 'Currently only 1 participating outlet is supported'),
  description: optionalTrimmedString,

  ownerFullName: z
    .string({ required_error: "Owner's full name is required" })
    .trim()
    .min(1, "Owner's full name is required")
    .max(100, "Owner's full name cannot exceed 100 characters"),
  mobileNumber: z
    .string({ required_error: 'Mobile number is required' })
    .trim()
    .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian mobile number'),
  landlineNumber: z
    .string()
    .trim()
    .optional()
    .transform((val, ctx) => {
      if (!val) return undefined;
      if (!LANDLINE_REGEX.test(val)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please provide a valid landline number',
        });
        return z.NEVER;
      }
      return val;
    }),
  alternateContactPerson: optionalTrimmedString,
  alternateContactNumber: z
    .string()
    .trim()
    .optional()
    .transform((val, ctx) => {
      if (!val) return undefined;
      if (!INDIAN_PHONE_REGEX.test(val)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please provide a valid Indian mobile number for alternate contact',
        });
        return z.NEVER;
      }
      return val;
    }),

  doorNumber: z
    .string({ required_error: 'Door number / building name is required' })
    .trim()
    .min(1, 'Door number / building name is required'),
  street: z
    .string({ required_error: 'Street / area is required' })
    .trim()
    .min(1, 'Street / area is required'),
  city: z
    .string({ required_error: 'Village / town / city is required' })
    .trim()
    .min(1, 'Village / town / city is required'),
  district: z
    .string({ required_error: 'District is required' })
    .trim()
    .min(1, 'District is required'),
  state: z
    .string({ required_error: 'State is required' })
    .trim()
    .min(1, 'State is required'),
  pinCode: z
    .string({ required_error: 'PIN code is required' })
    .trim()
    .regex(PIN_CODE_REGEX, 'Please provide a valid 6-digit Indian PIN code'),
  mapLocation: optionalTrimmedString,
  latitude: z.preprocess(
    (val) => (val === undefined || val === null || val === '' ? undefined : Number(val)),
    z.number().min(-90).max(90).optional()
  ),
  longitude: z.preprocess(
    (val) => (val === undefined || val === null || val === '' ? undefined : Number(val)),
    z.number().min(-180).max(180).optional()
  ),

  fssaiNumber: z
    .string({ required_error: 'FSSAI registration / licence number is required' })
    .trim()
    .regex(FSSAI_NUMBER_REGEX, 'FSSAI number must be 14 digits'),
  fssaiCategory: z.enum(FSSAI_CATEGORIES, {
    errorMap: () => ({ message: 'Invalid FSSAI licence category' }),
  }),
});

export const traditionalRestaurantSignupSchema = restaurantDetailsSchema.extend({
  name: z
    .string({ required_error: 'Full name is required' })
    .trim()
    .min(1, 'Full name is required')
    .max(100, 'Name cannot exceed 100 characters'),
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  phone: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z
      .string()
      .trim()
      .regex(INDIAN_PHONE_REGEX, 'Please provide a valid Indian mobile number')
      .optional()
  ),
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters long')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  role: z
    .literal('RESTAURANT_REPRESENTATIVE', {
      errorMap: () => ({
        message: 'Role must be RESTAURANT_REPRESENTATIVE for restaurant registration',
      }),
    })
    .default('RESTAURANT_REPRESENTATIVE'),
});

export type RestaurantDetailsInput = z.infer<typeof restaurantDetailsSchema>;
export type TraditionalRestaurantSignupInput = z.infer<
  typeof traditionalRestaurantSignupSchema
>;
