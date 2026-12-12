import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const NEED_CATEGORIES = [
  'FOOD',
  'CLOTHING',
  'GROCERIES',
  'MEDICINE',
  'EDUCATION',
  'HYGIENE',
  'ESSENTIALS',
  'CELEBRATE_WITH_PURPOSE',
] as const;
export type NeedCategory = (typeof NEED_CATEGORIES)[number];

export const FOOD_NEED_CATEGORIES = ['FOOD', 'GROCERIES'] as const;
const FOOD_NEED_CATEGORY_SET = new Set<string>(FOOD_NEED_CATEGORIES);

export function isFoodNeedCategory(category: string): boolean {
  return FOOD_NEED_CATEGORY_SET.has(category);
}

export function areAllNeedItemsFood(
  items: ReadonlyArray<{ category: string }>
): boolean {
  return items.length > 0 && items.every((item) => isFoodNeedCategory(item.category));
}

export const REQUEST_AUDIENCES = [
  'ANY_ELIGIBLE_RESTAURANT',
  'SPECIFIC_RESTAURANT',
] as const;
export type RequestAudience = (typeof REQUEST_AUDIENCES)[number];

export const NEED_UNITS = [
  'kg',
  'litres',
  'packets',
  'meals',
  'sets',
  'pieces',
  'boxes',
  'kits',
  'units',
] as const;
export type NeedUnit = (typeof NEED_UNITS)[number];

export const NEED_URGENCIES = ['HIGH', 'MEDIUM', 'LOW'] as const;
export type NeedUrgency = (typeof NEED_URGENCIES)[number];

export const NEED_STATUSES = [
  'ACTIVE',
  'PARTIALLY_FULFILLED',
  'FULFILLED',
  'EXPIRED',
  'CLOSED',
] as const;
export type NeedStatus = (typeof NEED_STATUSES)[number];

export interface INeedRequestItem {
  _id?: Types.ObjectId;
  itemName: string;
  category: NeedCategory;
  description?: string;
  quantityRequired: number;
  reservedQuantity: number;
  fulfilledQuantity: number;
  remainingQuantity: number;
  unit: NeedUnit;
  status: NeedStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface INeed {
  institutionId: Types.ObjectId;
  createdByUserId: Types.ObjectId;
  title: string;
  category: NeedCategory;
  itemName: string;
  description: string;
  additionalDetails?: string;
  quantityRequired: number;
  fulfilledQuantity: number;
  reservedQuantity: number;
  remainingQuantity: number;
  unit: NeedUnit;
  urgency: NeedUrgency;
  status: NeedStatus;
  isMultiItem?: boolean;
  items?: INeedRequestItem[];
  requestAudience?: RequestAudience | null;
  targetRestaurantId?: Types.ObjectId | null;
  targetRestaurantName?: string | null;
  requiredByDate: Date;
  deadlineTimezone?: string;
  expiredAt?: Date | null;
  closedAt?: Date | null;
  closedByUserId?: Types.ObjectId | null;
  closeReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type NeedDocument = HydratedDocument<INeed>;

const needRequestItemSchema = new Schema<INeedRequestItem>(
  {
    itemName: {
      type: String,
      required: [true, 'Item name is required'],
      trim: true,
      minlength: [2, 'Item name must be at least 2 characters'],
      maxlength: [120, 'Item name cannot exceed 120 characters'],
    },
    category: {
      type: String,
      enum: NEED_CATEGORIES,
      required: [true, 'Item category is required'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [600, 'Item description cannot exceed 600 characters'],
      default: '',
    },
    quantityRequired: {
      type: Number,
      required: true,
      min: [1, 'Item required quantity must be at least 1'],
      max: [100000, 'Item required quantity cannot exceed 100,000'],
    },
    reservedQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Reserved quantity cannot be negative'],
    },
    fulfilledQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Fulfilled quantity cannot be negative'],
    },
    remainingQuantity: {
      type: Number,
      required: true,
      min: [0, 'Remaining quantity cannot be negative'],
    },
    unit: {
      type: String,
      enum: NEED_UNITS,
      required: [true, 'Item unit is required'],
    },
    status: {
      type: String,
      enum: NEED_STATUSES,
      required: true,
      default: 'ACTIVE',
    },
  },
  { timestamps: true }
);

const needSchema = new Schema<INeed>(
  {
    institutionId: {
      type: Schema.Types.ObjectId,
      ref: 'Institution',
      required: [true, 'Institution reference is required'],
      index: true,
    },
    createdByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator representative is required'],
    },
    title: {
      type: String,
      required: [true, 'Request title is required'],
      trim: true,
      minlength: [3, 'Request title must be at least 3 characters'],
      maxlength: [140, 'Request title cannot exceed 140 characters'],
    },
    category: {
      type: String,
      enum: {
        values: NEED_CATEGORIES,
        message: 'Invalid need category',
      },
      required: [true, 'Category is required'],
      index: true,
    },
    itemName: {
      type: String,
      required: [true, 'Item or resource name is required'],
      trim: true,
      minlength: [2, 'Item or resource name must be at least 2 characters'],
      maxlength: [120, 'Item or resource name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [1500, 'Description cannot exceed 1500 characters'],
    },
    additionalDetails: {
      type: String,
      trim: true,
      maxlength: [1000, 'Additional details cannot exceed 1000 characters'],
      default: '',
    },
    quantityRequired: {
      type: Number,
      required: [true, 'Required quantity is required'],
      min: [1, 'Required quantity must be at least 1'],
      max: [100000, 'Required quantity cannot exceed 100,000'],
    },
    fulfilledQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Fulfilled quantity cannot be negative'],
    },
    reservedQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Reserved quantity cannot be negative'],
    },
    remainingQuantity: {
      type: Number,
      required: true,
      min: [0, 'Remaining quantity cannot be negative'],
    },
    unit: {
      type: String,
      enum: {
        values: NEED_UNITS,
        message: 'Invalid unit',
      },
      required: [true, 'Unit is required'],
    },
    urgency: {
      type: String,
      enum: {
        values: NEED_URGENCIES,
        message: 'Urgency must be HIGH, MEDIUM, or LOW',
      },
      required: [true, 'Urgency is required'],
      default: 'MEDIUM',
    },
    status: {
      type: String,
      enum: {
        values: NEED_STATUSES,
        message: 'Invalid need status',
      },
      required: true,
      default: 'ACTIVE',
      index: true,
    },
    requiredByDate: {
      type: Date,
      required: [true, 'Required-by date is required'],
    },
    deadlineTimezone: {
      type: String,
      trim: true,
      default: 'Asia/Kolkata',
    },
    isMultiItem: {
      type: Boolean,
      default: false,
    },
    items: {
      type: [needRequestItemSchema],
      default: [],
    },
    requestAudience: {
      type: String,
      enum: [...REQUEST_AUDIENCES, null],
      default: null,
    },
    targetRestaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      default: null,
    },
    targetRestaurantName: {
      type: String,
      trim: true,
      default: null,
    },
    expiredAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    closedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    closeReason: {
      type: String,
      trim: true,
      maxlength: [300, 'Close reason cannot exceed 300 characters'],
      default: null,
    },
  },
  {
    collection: 'needs',
    timestamps: true,
  }
);

needSchema.index({ institutionId: 1, status: 1, createdAt: -1 });
needSchema.index({ status: 1, requiredByDate: 1 });

needSchema.pre('validate', function enforceQuantityInvariant() {
  if (Array.isArray(this.items) && this.items.length > 0) {
    let totalRequired = 0;
    let totalFulfilled = 0;
    let totalReserved = 0;

    for (const item of this.items) {
      const fulfilled =
        typeof item.fulfilledQuantity === 'number' ? item.fulfilledQuantity : 0;
      const reserved =
        typeof item.reservedQuantity === 'number' ? item.reservedQuantity : 0;

      if (fulfilled + reserved > item.quantityRequired) {
        this.invalidate(
          'items',
          `Item "${item.itemName}" required quantity cannot be less than fulfilled and reserved quantity`
        );
        return;
      }

      item.remainingQuantity = Math.max(
        0,
        Number((item.quantityRequired - fulfilled).toFixed(2))
      );
      totalRequired += item.quantityRequired;
      totalFulfilled += fulfilled;
      totalReserved += reserved;
    }

    this.isMultiItem = this.items.length > 1;
    this.quantityRequired = Number(totalRequired.toFixed(2));
    this.fulfilledQuantity = Number(totalFulfilled.toFixed(2));
    this.reservedQuantity = Number(totalReserved.toFixed(2));
    this.remainingQuantity = Math.max(
      0,
      Number((totalRequired - totalFulfilled).toFixed(2))
    );
    return;
  }

  const fulfilled =
    typeof this.fulfilledQuantity === 'number' ? this.fulfilledQuantity : 0;
  const reserved =
    typeof this.reservedQuantity === 'number' ? this.reservedQuantity : 0;

  if (typeof this.quantityRequired === 'number') {
    if (fulfilled + reserved > this.quantityRequired) {
      this.invalidate(
        'quantityRequired',
        reserved > 0
          ? 'Required quantity cannot be less than fulfilled and reserved quantity'
          : 'Required quantity cannot be less than fulfilled quantity'
      );
    } else {
      this.remainingQuantity = Math.max(
        0,
        Number((this.quantityRequired - fulfilled).toFixed(2))
      );
    }
  }
});

export const NeedModel = model<INeed>('Need', needSchema);
