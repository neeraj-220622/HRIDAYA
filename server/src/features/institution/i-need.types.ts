import type {
  NeedCategory,
  NeedStatus,
  NeedUnit,
  NeedUrgency,
  RequestAudience,
} from './i-need.model';

export interface NeedRequestItemInput {
  itemId?: string;
  itemName: string;
  category: NeedCategory;
  description?: string;
  quantityRequired: number;
  unit: NeedUnit;
}

export interface CreateNeedInput {
  title: string;
  category?: NeedCategory;
  itemName?: string;
  description: string;
  additionalDetails?: string;
  quantityRequired?: number;
  unit?: NeedUnit;
  items?: NeedRequestItemInput[];
  requestAudience?: RequestAudience | null;
  targetRestaurantId?: string | null;
  urgency: NeedUrgency;
  requiredByDate: Date;
  requiredByTime?: string;
}

export interface UpdateNeedInput {
  title?: string;
  category?: NeedCategory;
  itemName?: string;
  description?: string;
  additionalDetails?: string;
  quantityRequired?: number;
  unit?: NeedUnit;
  items?: NeedRequestItemInput[];
  requestAudience?: RequestAudience | null;
  targetRestaurantId?: string | null;
  urgency?: NeedUrgency;
  requiredByDate?: Date;
  requiredByTime?: string;
}

export interface CloseNeedInput {
  reason?: string;
}

export type NeedStatusFilter =
  | 'ALL'
  | 'OPEN_GROUP'
  | 'ACTIVE'
  | 'PARTIALLY_FULFILLED'
  | 'FULFILLED'
  | 'EXPIRED'
  | 'CLOSED';

export interface ListNeedsFilterInput {
  status?: NeedStatusFilter;
  category?: NeedCategory;
  urgency?: NeedUrgency;
}

export interface NeedContributionItemDto {
  id: string;
  needItemId?: string | null;
  itemName?: string | null;
  donorName: string;
  quantity: number;
  unit: string;
  status: string;
  createdAt: string;
}

export interface SafeNeedRequestItemDto {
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

export interface SafeNeedDto {
  id: string;
  institutionId: string;
  title: string;
  category: NeedCategory;
  itemName: string;
  description: string;
  additionalDetails: string;
  quantityRequired: number;
  reservedQuantity: number;
  fulfilledQuantity: number;
  remainingQuantity: number;
  availableQuantity: number;
  unit: NeedUnit;
  urgency: NeedUrgency;
  status: NeedStatus;
  isMultiItem: boolean;
  items: SafeNeedRequestItemDto[];
  requestAudience?: RequestAudience | null;
  targetRestaurantId?: string | null;
  targetRestaurantName?: string | null;
  requiredByDate: string;
  deadlineTimezone: string;
  expiredAt: string | null;
  closedAt: string | null;
  closeReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NeedListCountsDto {
  all: number;
  active: number;
  fulfilled: number;
  expired?: number;
  closed: number;
}

export interface InstitutionNeedListResponseDto {
  needs: SafeNeedDto[];
  counts: NeedListCountsDto;
}

export interface InstitutionNeedDetailResponseDto {
  need: SafeNeedDto;
  contributions: NeedContributionItemDto[];
  contributionSummaryAvailable: boolean;
}
