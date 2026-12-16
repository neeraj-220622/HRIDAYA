import { Types } from 'mongoose';
import { z } from 'zod';

const quantity = z
  .number()
  .finite()
  .min(0)
  .max(100000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
    'Quantity can have at most 2 decimal places');

const objectId = z.string().trim().refine(Types.ObjectId.isValid, 'Invalid identifier');

const quantitiesSchema = z
  .object({
    utilized: quantity.default(0),
    damaged: quantity.default(0),
    transferred: quantity.default(0),
    unaccounted: quantity.default(0),
    inStock: quantity.default(0),
  })
  .strict()
  .refine((values) => Object.values(values).some((value) => value > 0), {
    message: 'At least one reported quantity must be greater than zero',
  });

export const submitUtilisationReportSchema = z
  .object({
    reportDate: z.coerce.date(),
    location: z.string().trim().min(2).max(300),
    description: z.string().trim().min(3).max(1000),
    quantities: quantitiesSchema,
    idempotencyKey: z.string().trim().min(8).max(128).optional(),
    needId: objectId.optional(),
    needItemId: objectId.optional(),
    itemName: z.string().trim().min(2).max(120).optional(),
    category: z.string().trim().min(2).max(80).optional(),
    unit: z.string().trim().min(1).max(40),
    damagedExplanation: z.string().trim().max(1000).optional(),
    transferDestination: z.string().trim().max(300).optional(),
    transferExplanation: z.string().trim().max(1000).optional(),
    unaccountedExplanation: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const linkedToNeed = Boolean(value.needId);
    if (value.needItemId && !value.needId) {
      ctx.addIssue({ code: 'custom', path: ['needItemId'], message: 'needId is required with needItemId' });
    }
    if (!linkedToNeed && (!value.itemName || !value.category)) {
      ctx.addIssue({ code: 'custom', path: ['itemName'], message: 'Direct offers require itemName and category' });
    }
    if (value.quantities.damaged > 0 && !value.damagedExplanation?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['damagedExplanation'], message: 'Explain why the goods were damaged' });
    }
    if (value.quantities.transferred > 0) {
      if (!value.transferDestination?.trim()) {
        ctx.addIssue({ code: 'custom', path: ['transferDestination'], message: 'Transfer destination is required' });
      }
      if (!value.transferExplanation?.trim()) {
        ctx.addIssue({ code: 'custom', path: ['transferExplanation'], message: 'Explain the transfer' });
      }
    }
    if (value.quantities.unaccounted > 0 && !value.unaccountedExplanation?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['unaccountedExplanation'], message: 'Explain the unaccounted quantity' });
    }
  });

export type SubmitUtilisationReportInput = z.infer<typeof submitUtilisationReportSchema>;

export const stockQuerySchema = z
  .object({
    needId: objectId.optional(),
    needItemId: objectId.optional(),
    itemName: z.string().trim().min(2).max(120).optional(),
    category: z.string().trim().min(2).max(80).optional(),
    unit: z.string().trim().min(1).max(40).optional(),
  })
  .strict()
  .refine((value) => !value.needItemId || Boolean(value.needId), {
    path: ['needItemId'],
    message: 'needId is required with needItemId',
  });

export type StockQuery = z.infer<typeof stockQuerySchema>;
