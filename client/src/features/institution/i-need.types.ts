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

export type RequestAudience = 'ANY_ELIGIBLE_RESTAURANT' | 'SPECIFIC_RESTAURANT';

export interface EligibleRestaurantOption {
  id: string;
  restaurantName: string;
  businessType: string;
  city: string;
  state: string;
}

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

export type NeedTabFilter =
  | 'ALL'
  | 'OPEN_GROUP'
  | 'FULFILLED'
  | 'EXPIRED'
  | 'CLOSED';

export interface NeedRequestItem {
  id: string;
  itemName: string;
  category: NeedCategory;
  description: string;
  quantityRequired: number;
  reservedQuantity: number;
  fulfilledQuantity: number;
  remainingQuantity: number;
  availableQuantity: number;
  unit: NeedUnit;
  status: NeedStatus;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionNeed {
  id: string;
  institutionId: string;
  title: string;
  category: NeedCategory;
  itemName: string;
  description: string;
  additionalDetails: string;
  quantityRequired: number;
  reservedQuantity?: number;
  fulfilledQuantity: number;
  remainingQuantity: number;
  availableQuantity?: number;
  unit: NeedUnit;
  urgency: NeedUrgency;
  status: NeedStatus;
  isMultiItem?: boolean;
  items?: NeedRequestItem[];
  requestAudience?: RequestAudience | null;
  targetRestaurantId?: string | null;
  targetRestaurantName?: string | null;
  requiredByDate: string;
  deadlineTimezone?: string;
  expiredAt?: string | null;
  closedAt: string | null;
  closeReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NeedListCounts {
  all: number;
  active: number;
  fulfilled: number;
  expired?: number;
  closed: number;
}

export interface InstitutionNeedListData {
  needs: InstitutionNeed[];
  counts: NeedListCounts;
}

export interface NeedContributionItem {
  id: string;
  needItemId?: string | null;
  itemName?: string | null;
  donorName: string;
  quantity: number;
  unit: string;
  status: string;
  createdAt: string;
}

export interface InstitutionNeedDetailData {
  need: InstitutionNeed;
  contributions: NeedContributionItem[];
  contributionSummaryAvailable: boolean;
}

export interface CreateNeedItemPayload {
  itemId?: string;
  itemName: string;
  category: NeedCategory;
  description?: string;
  quantityRequired: number;
  unit: NeedUnit;
}

export interface CreateNeedPayload {
  title: string;
  category?: NeedCategory;
  itemName?: string;
  description: string;
  additionalDetails?: string;
  quantityRequired?: number;
  unit?: NeedUnit;
  items?: CreateNeedItemPayload[];
  requestAudience?: RequestAudience | null;
  targetRestaurantId?: string | null;
  urgency: NeedUrgency;
  requiredByDate: string;
  requiredByTime?: string;
}

export type UpdateNeedPayload = Partial<CreateNeedPayload>;

export interface CloseNeedPayload {
  reason?: string;
}

export const NEED_CATEGORY_LABELS: Record<NeedCategory, string> = {
  FOOD: 'Prepared Food',
  CLOTHING: 'Clothing & Linen',
  GROCERIES: 'Groceries & Grains',
  MEDICINE: 'Medicines & Health',
  EDUCATION: 'Education & Stationery',
  HYGIENE: 'Hygiene & Sanitation',
  ESSENTIALS: 'Daily Essentials',
  CELEBRATE_WITH_PURPOSE: 'Celebrate with Purpose',
};

export const NEED_URGENCY_META: Record<
  NeedUrgency,
  { label: string; hint: string; badgeClass: string }
> = {
  HIGH: {
    label: 'High Urgency',
    hint: 'Immediate attention required within days',
    badgeClass: 'border-[#A8382A]/35 bg-[#F9E3DF] text-[#8E2A1E]',
  },
  MEDIUM: {
    label: 'Medium Urgency',
    hint: 'Important upcoming operational requirement',
    badgeClass: 'border-[#B85F38]/40 bg-[#F2D9C9] text-[#3A2016]',
  },
  LOW: {
    label: 'Low Urgency',
    hint: 'Flexible timeline for ongoing stock replenishment',
    badgeClass: 'border-[#D9BFA9] bg-[#F6E8DF] text-[#6E5043]',
  },
};

export const NEED_STATUS_META: Record<
  NeedStatus,
  { label: string; badgeClass: string }
> = {
  ACTIVE: {
    label: 'Active',
    badgeClass: 'border-[#B85F38]/45 bg-[#FCF4EE] text-[#B85F38]',
  },
  PARTIALLY_FULFILLED: {
    label: 'Partially Fulfilled',
    badgeClass: 'border-[#C26A3F]/50 bg-[#F2D9C9] text-[#3A2016]',
  },
  FULFILLED: {
    label: 'Fulfilled',
    badgeClass: 'border-[#3A7D56]/35 bg-[#E7F3EC] text-[#225839]',
  },
  EXPIRED: {
    label: 'Expired',
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  CLOSED: {
    label: 'Closed',
    badgeClass: 'border-[#D9BFA9] bg-[#EFE3DA] text-[#6E5043]',
  },
};

export function getNeedFulfilmentPercent(
  need: Pick<InstitutionNeed, 'quantityRequired' | 'fulfilledQuantity'>
): number {
  if (need.quantityRequired <= 0) {
    return 0;
  }
  const ratio = (need.fulfilledQuantity / need.quantityRequired) * 100;
  return Math.min(100, Math.max(0, Math.round(ratio)));
}

export function formatNeedDate(isoValue: string | null | undefined): string {
  if (!isoValue) {
    return 'Not specified';
  }
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) {
    return isoValue;
  }
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function toDateInputValue(isoValue: string | null | undefined): string {
  if (!isoValue) {
    return '';
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(isoValue)) {
    return isoValue.slice(0, 10);
  }
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return parsed.toISOString().slice(0, 10);
}
