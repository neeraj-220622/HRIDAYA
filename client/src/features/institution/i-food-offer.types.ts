import type { SafePickupCoordinationDto } from '../../types/pickup';

export type InstitutionFoodOfferDeliveryMethod =
  | 'INSTITUTION_PICKUP'
  | 'RESTAURANT_DELIVER';

export interface InstitutionFoodOfferRuleCheck {
  ruleCode: string;
  label: string;
  passed: boolean;
  reason?: string;
}

export interface InstitutionFoodOfferItem {
  id: string;
  restaurantId: string;
  restaurantName: string;
  itemName: string;
  foodCategory: 'COOKED_MEALS' | 'PACKED_FOOD' | 'RAW_INGREDIENTS';
  quantity: number;
  allocatedQuantity: number;
  remainingQuantity: number;
  unit: string;
  description: string;
  preparedAt: string | null;
  availableUntil: string;
  storageType: string;
  storageTemperatureCelsius: number | null;
  sealedPackaging: boolean;
  pickupAddress: string;
  pickupWindowLabel?: string;
  preferredDeliveryMethod: InstitutionFoodOfferDeliveryMethod;
  targetNeedId: string | null;
  targetNeedItemId?: string | null;
  targetInstitutionId: string | null;
  targetInstitutionName: string | null;
  hasPhoto: boolean;
  photoUrl: string | null;
  eligibilityStatus: 'PENDING_CHECK' | 'ELIGIBLE' | 'INELIGIBLE';
  ineligibilityReasons: string[];
  eligibilityRuleChecks: InstitutionFoodOfferRuleCheck[];
  offerStatus: string;
  acceptedInstitutionId: string | null;
  acceptedInstitutionName: string | null;
  acceptedQuantity: number;
  acceptedAt: string | null;
  pickupDetails: {
    method: InstitutionFoodOfferDeliveryMethod;
    scheduledDate: string;
    scheduledTimeSlot: string;
    notes?: string;
    updatedByRole: string;
    updatedAt: string;
  } | null;
  pickupCoordination?: SafePickupCoordinationDto;
  receivedQuantity: number | null;
  receiptNotes?: string;
  receiptConfirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
