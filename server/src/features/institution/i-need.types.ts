import type {
  NeedCategory,
  NeedStatus,
  NeedUnit,
  NeedUrgency,
} from './i-need.model';

export interface CreateNeedInput {
  title: string;
  category: NeedCategory;
  itemName: string;
  description: string;
  additionalDetails?: string;
  quantityRequired: number;
  unit: NeedUnit;
  urgency: NeedUrgency;
  requiredByDate: Date;
}

export interface UpdateNeedInput {
  title?: string;
  category?: NeedCategory;
  itemName?: string;
  description?: string;
  additionalDetails?: string;
  quantityRequired?: number;
  unit?: NeedUnit;
  urgency?: NeedUrgency;
  requiredByDate?: Date;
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
  | 'CLOSED';

export interface ListNeedsFilterInput {
  status?: NeedStatusFilter;
  category?: NeedCategory;
  urgency?: NeedUrgency;
}

export interface NeedContributionItemDto {
  id: string;
  donorName: string;
  quantity: number;
  unit: string;
  status: string;
  createdAt: string;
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
  fulfilledQuantity: number;
  remainingQuantity: number;
  unit: NeedUnit;
  urgency: NeedUrgency;
  status: NeedStatus;
  requiredByDate: string;
  closedAt: string | null;
  closeReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NeedListCountsDto {
  all: number;
  active: number;
  fulfilled: number;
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
