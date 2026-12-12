import axios from 'axios';
import api from '../../../services/api';
import type {
  CreateFoodOfferDraft,
  DeliverySchedule,
  DonationDraft,
  FoodOfferDeliveryMethod,
  FoodRequestItem,
  FoodStorageType,
  MatchingInstitutionNeed,
  RestaurantDonation,
  RestaurantFoodOffer,
  RestaurantInstitution,
} from '../types/r-types';

export function getRestaurantApiErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string; errors?: Array<{ message?: string }> }
      | undefined;
    if (data?.errors && data.errors.length > 0 && data.errors[0]?.message) {
      return data.errors[0].message;
    }
    if (data?.message) {
      return data.message;
    }
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function formatRestaurantDistance(
  distanceKm?: number | null,
  distanceLabel?: string
): string {
  if (typeof distanceKm === 'number' && Number.isFinite(distanceKm)) {
    if (distanceLabel && distanceLabel.trim()) {
      return distanceLabel;
    }
    if (distanceKm < 1) {
      return `${Math.max(1, Math.round(distanceKm * 1000))} m`;
    }
    return `${Number(distanceKm.toFixed(1))} km`;
  }
  return 'Distance unavailable';
}

function mapFoodOfferStatusToDonationStatus(
  status: RestaurantFoodOffer['offerStatus']
): RestaurantDonation['status'] {
  switch (status) {
    case 'ACCEPTED':
      return 'ACCEPTED';
    case 'PICKUP_SCHEDULED':
    case 'IN_TRANSIT':
    case 'DELIVERED':
      return 'IN_PROGRESS';
    case 'RECEIPT_CONFIRMED':
      return 'COMPLETED';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'REJECTED':
      return 'REJECTED';
    case 'EXPIRED':
      return 'EXPIRED';
    case 'DRAFT':
    case 'PUBLISHED':
    default:
      return 'PENDING_APPROVAL';
  }
}

export function mapFoodOfferToDonationCard(
  offer: RestaurantFoodOffer
): RestaurantDonation {
  const mappedStatus = mapFoodOfferStatusToDonationStatus(offer.offerStatus);
  const instName =
    offer.acceptedInstitutionName ||
    offer.targetInstitutionName ||
    (offer.offerStatus === 'PUBLISHED'
      ? 'Open to Verified Institutions'
      : offer.offerStatus === 'DRAFT'
        ? 'Draft Offer'
        : 'Food Offer');

  const submittedLabel = new Date(offer.createdAt).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  return {
    id: offer.id,
    requestId: offer.targetNeedId || offer.id,
    institutionId: offer.acceptedInstitutionId || offer.targetInstitutionId || offer.restaurantId,
    institutionName: instName,
    foodName: offer.itemName,
    foodCategory: offer.foodCategory,
    quantity: offer.quantity,
    unit: offer.unit,
    preparedAt: offer.preparedAt || offer.createdAt,
    safeUntil: offer.availableUntil,
    deliveryMethod:
      offer.preferredDeliveryMethod === 'RESTAURANT_DELIVER'
        ? 'WE_DELIVER'
        : 'INSTITUTION_PICKUP',
    status: mappedStatus,
    offerStatus: offer.offerStatus,
    statusLabel: offer.offerStatus.replace(/_/g, ' '),
    submittedAtLabel: submittedLabel,
    cancelledAt: offer.cancelledAt ?? null,
    cancellationReason: offer.cancellationReason,
    deliverySchedule: offer.pickupDetails
      ? {
          date: offer.pickupDetails.scheduledDate,
          timeSlot: offer.pickupDetails.scheduledTimeSlot,
          method:
            offer.pickupDetails.method === 'RESTAURANT_DELIVER'
              ? 'WE_DELIVER'
              : 'INSTITUTION_PICKUP',
          notes: offer.pickupDetails.notes,
        }
      : undefined,
    timeline: [
      {
        stepNumber: 1,
        title: offer.offerStatus === 'DRAFT' ? 'Draft Recorded' : 'Offer Published',
        subtitle:
          offer.eligibilityStatus === 'ELIGIBLE'
            ? 'Passed rule-based eligibility checks'
            : offer.ineligibilityReasons[0] || 'Pending eligibility check',
        state: 'completed',
      },
      {
        stepNumber: 2,
        title: 'Institution Acceptance',
        subtitle: offer.acceptedInstitutionName
          ? `Accepted by ${offer.acceptedInstitutionName}`
          : 'Awaiting verified institution review',
        state: offer.acceptedAt
          ? 'completed'
          : offer.offerStatus === 'PUBLISHED'
            ? 'current'
            : 'upcoming',
      },
      {
        stepNumber: 3,
        title: 'Pickup / Delivery',
        subtitle: offer.pickupDetails
          ? `${offer.pickupDetails.scheduledDate} • ${offer.pickupDetails.scheduledTimeSlot}`
          : 'Coordinate pickup or restaurant drop-off',
        state:
          offer.offerStatus === 'PICKUP_SCHEDULED' ||
          offer.offerStatus === 'IN_TRANSIT' ||
          offer.offerStatus === 'DELIVERED' ||
          offer.offerStatus === 'RECEIPT_CONFIRMED'
            ? 'completed'
            : offer.acceptedAt
              ? 'current'
              : 'upcoming',
      },
      {
        stepNumber: 4,
        title: 'Receipt Confirmed',
        subtitle: offer.receiptConfirmedAt
          ? `${offer.receivedQuantity ?? offer.quantity} ${offer.unit.toLowerCase()} confirmed received`
          : 'Institution confirms physical receipt upon handover',
        state: offer.receiptConfirmedAt ? 'completed' : 'upcoming',
      },
    ],
  };
}

function formatCategoryLabel(rawCategory: string): string {
  return rawCategory
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function buildFoodTitle(title: string, itemName?: string): string {
  const cleanTitle = title.trim();
  const cleanItem = itemName?.trim() ?? '';
  if (!cleanItem) return cleanTitle;
  if (cleanTitle.toLowerCase().includes(cleanItem.toLowerCase())) {
    return cleanTitle;
  }
  return `${cleanTitle} — ${cleanItem}`;
}

export function mapMatchingNeedToFoodRequestItem(
  need: MatchingInstitutionNeed
): FoodRequestItem {
  const rawUnit = need.unit?.trim() || 'meals';
  const unitLower = rawUnit.toLowerCase();
  const mappedCategory: FoodRequestItem['foodCategory'] =
    need.category === 'GROCERIES'
      ? 'RAW_INGREDIENTS'
      : unitLower.includes('pack') || unitLower.includes('box')
        ? 'PACKED_FOOD'
        : 'COOKED_MEALS';
  const mappedUnit: FoodRequestItem['unit'] = unitLower.includes('kg')
    ? 'Kg'
    : unitLower.includes('pack') || unitLower.includes('box')
      ? 'Packs'
      : 'Meals';

  const distKm =
    typeof need.distanceKm === 'number' && Number.isFinite(need.distanceKm)
      ? need.distanceKm
      : null;

  const fulfilledQty = Math.max(0, need.fulfilledQuantity ?? 0);
  const reservedQty = Math.max(
    0,
    need.reservedQuantity ??
      Math.max(0, need.quantityRequired - fulfilledQty - need.unallocatedRemaining)
  );

  const parsedNeedBy = new Date(need.requiredByDate);
  const needByLabel = Number.isNaN(parsedNeedBy.getTime())
    ? 'Upcoming'
    : parsedNeedBy.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

  const imageVariant: FoodRequestItem['imageVariant'] =
    mappedCategory === 'RAW_INGREDIENTS'
      ? 'dry-rations'
      : mappedCategory === 'PACKED_FOOD'
        ? 'packed-snacks'
        : 'rice-curry';

  return {
    id: need.itemId || need.targetNeedItemId || need.targetNeedId || need.id,
    targetNeedId: need.targetNeedId || need.id,
    targetNeedItemId: need.targetNeedItemId ?? null,
    itemName: need.itemName,
    institutionId: need.institutionId,
    institutionName: need.institutionName,
    institutionCategory: need.institutionType,
    institutionTypeLabel:
      need.institutionType === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home',
    foodTitle: buildFoodTitle(need.title, need.itemName),
    foodCategory: mappedCategory,
    foodCategoryLabel: formatCategoryLabel(need.category),
    description: need.description,
    totalQuantity: need.quantityRequired,
    fulfilledQuantity: fulfilledQty,
    reservedQuantity: reservedQty,
    remainingQuantity: need.unallocatedRemaining,
    unit: mappedUnit,
    unitLabel: rawUnit,
    city: need.city,
    area: need.area,
    address: need.address,
    distanceKm: distKm,
    distanceLabel: formatRestaurantDistance(distKm, need.distanceLabel),
    urgency: need.urgency,
    needByLabel,
    needByIso: need.requiredByDate,
    foodPreference: 'Vegetarian',
    requestAudience: need.requestAudience ?? null,
    isDirectRequestToMe: Boolean(need.isDirectRequestToMe),
    imageVariant,
  };
}

export function mapMatchingNeedsToInstitutions(
  needs: MatchingInstitutionNeed[]
): RestaurantInstitution[] {
  const byId = new Map<string, RestaurantInstitution>();
  for (const n of needs) {
    if (byId.has(n.institutionId)) continue;
    const distKm =
      typeof n.distanceKm === 'number' && Number.isFinite(n.distanceKm)
        ? n.distanceKm
        : null;
    const locality = [n.area, n.city].filter(Boolean).join(', ');
    byId.set(n.institutionId, {
      id: n.institutionId,
      name: n.institutionName,
      category: n.institutionType,
      categoryLabel:
        n.institutionType === 'ORPHANAGE'
          ? 'Verified Orphanage'
          : 'Verified Old-Age Home',
      verified: true,
      distanceKm: distKm,
      distanceLabel: formatRestaurantDistance(distKm, n.distanceLabel),
      about:
        n.institutionDescription?.trim() ||
        (locality
          ? `Verified institutional care partner in ${locality}.`
          : 'Verified institutional care partner on HRIDAYA.'),
      residentsLabel:
        typeof n.residentCapacity === 'number' && n.residentCapacity > 0
          ? `${n.residentCapacity} residents`
          : 'Verified Partner',
      address: n.address || locality || 'Address verified on file',
      coverVariant: n.institutionType === 'ORPHANAGE' ? 'orphanage' : 'old-age-home',
      galleryItems: [],
    });
  }
  return Array.from(byId.values());
}

export const restaurantService = {
  async listInstitutions(): Promise<RestaurantInstitution[]> {
    const needs = await this.listMatchingNeeds();
    return mapMatchingNeedsToInstitutions(needs);
  },

  async listMatchingNeeds(offerId?: string): Promise<MatchingInstitutionNeed[]> {
    const url = offerId
      ? `/food-offers/${offerId}/matching-needs`
      : '/food-offers/matching-needs';
    const response = await api.get<{
      data: { needs: MatchingInstitutionNeed[] };
    }>(url);
    return response.data.data.needs;
  },

  async listFoodRequests(): Promise<FoodRequestItem[]> {
    const needs = await this.listMatchingNeeds();
    return needs.map(mapMatchingNeedToFoodRequestItem);
  },

  async listFoodOffers(): Promise<RestaurantFoodOffer[]> {
    const response = await api.get<{
      data: { offers: RestaurantFoodOffer[] };
    }>('/food-offers/mine');
    return response.data.data.offers;
  },

  async getFoodOfferById(offerId: string): Promise<RestaurantFoodOffer> {
    const response = await api.get<{
      data: { offer: RestaurantFoodOffer };
    }>(`/food-offers/${offerId}`);
    return response.data.data.offer;
  },

  async fetchOfferPhotoBlobUrl(photoUrl: string): Promise<string> {
    const cleaned = photoUrl.startsWith('/api/')
      ? photoUrl.slice(4)
      : photoUrl;
    const response = await api.get<Blob>(cleaned, { responseType: 'blob' });
    return URL.createObjectURL(response.data);
  },

  async createFoodOffer(
    draft: CreateFoodOfferDraft
  ): Promise<{ offer: RestaurantFoodOffer; deduplicated: boolean }> {
    const key =
      draft.idempotencyKey?.trim() ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

    const headers: Record<string, string> = {
      'Idempotency-Key': key,
    };

    if (draft.photoFile) {
      const formData = new FormData();
      formData.append('itemName', draft.itemName);
      formData.append('foodCategory', draft.foodCategory);
      formData.append('quantity', String(draft.quantity));
      formData.append('unit', draft.unit);
      formData.append('description', draft.description);
      if (draft.preparedAt) formData.append('preparedAt', draft.preparedAt);
      formData.append('availableUntil', draft.availableUntil);
      formData.append('storageType', draft.storageType);
      if (typeof draft.storageTemperatureCelsius === 'number') {
        formData.append(
          'storageTemperatureCelsius',
          String(draft.storageTemperatureCelsius)
        );
      }
      formData.append('sealedPackaging', String(draft.sealedPackaging));
      formData.append('markedUnsafe', String(draft.markedUnsafe));
      if (draft.pickupAddress) formData.append('pickupAddress', draft.pickupAddress);
      if (draft.pickupWindowLabel) {
        formData.append('pickupWindowLabel', draft.pickupWindowLabel);
      }
      formData.append('preferredDeliveryMethod', draft.preferredDeliveryMethod);
      if (draft.targetNeedId) formData.append('targetNeedId', draft.targetNeedId);
      if (draft.targetNeedItemId) {
        formData.append('targetNeedItemId', draft.targetNeedItemId);
      }
      if (draft.targetInstitutionId) {
        formData.append('targetInstitutionId', draft.targetInstitutionId);
      }
      formData.append('saveAsDraft', String(Boolean(draft.saveAsDraft)));
      formData.append('idempotencyKey', key);
      formData.append('photo', draft.photoFile);

      const response = await api.post<{
        data: { offer: RestaurantFoodOffer; deduplicated?: boolean };
      }>('/food-offers', formData, {
        headers: {
          ...headers,
          'Content-Type': 'multipart/form-data',
        },
      });
      return {
        offer: response.data.data.offer,
        deduplicated: Boolean(response.data.data.deduplicated),
      };
    }

    const payload = {
      itemName: draft.itemName,
      foodCategory: draft.foodCategory,
      quantity: draft.quantity,
      unit: draft.unit,
      description: draft.description,
      ...(draft.preparedAt ? { preparedAt: draft.preparedAt } : {}),
      availableUntil: draft.availableUntil,
      storageType: draft.storageType,
      ...(typeof draft.storageTemperatureCelsius === 'number'
        ? { storageTemperatureCelsius: draft.storageTemperatureCelsius }
        : {}),
      sealedPackaging: draft.sealedPackaging,
      markedUnsafe: draft.markedUnsafe,
      ...(draft.pickupAddress ? { pickupAddress: draft.pickupAddress } : {}),
      ...(draft.pickupWindowLabel ? { pickupWindowLabel: draft.pickupWindowLabel } : {}),
      preferredDeliveryMethod: draft.preferredDeliveryMethod,
      ...(draft.targetNeedId ? { targetNeedId: draft.targetNeedId } : {}),
      ...(draft.targetNeedItemId
        ? { targetNeedItemId: draft.targetNeedItemId }
        : {}),
      ...(draft.targetInstitutionId
        ? { targetInstitutionId: draft.targetInstitutionId }
        : {}),
      saveAsDraft: Boolean(draft.saveAsDraft),
      idempotencyKey: key,
    };

    const response = await api.post<{
      data: { offer: RestaurantFoodOffer; deduplicated?: boolean };
    }>('/food-offers', payload, { headers });
    return {
      offer: response.data.data.offer,
      deduplicated: Boolean(response.data.data.deduplicated),
    };
  },

  async publishFoodOffer(offerId: string): Promise<RestaurantFoodOffer> {
    const response = await api.post<{ data: { offer: RestaurantFoodOffer } }>(
      `/food-offers/${offerId}/publish`
    );
    return response.data.data.offer;
  },

  async cancelFoodOffer(
    offerId: string,
    reason?: string
  ): Promise<RestaurantFoodOffer> {
    const response = await api.patch<{ data: { offer: RestaurantFoodOffer } }>(
      `/food-offers/${offerId}/cancel`,
      reason ? { reason } : {}
    );
    return response.data.data.offer;
  },

  async submitOfferToNeed(
    offerId: string,
    target: {
      targetNeedId?: string;
      targetNeedItemId?: string;
      targetInstitutionId?: string;
    }
  ): Promise<RestaurantFoodOffer> {
    const response = await api.post<{ data: { offer: RestaurantFoodOffer } }>(
      `/food-offers/${offerId}/submit-to-need`,
      target
    );
    return response.data.data.offer;
  },

  async coordinateFoodOfferDelivery(
    offerId: string,
    payload: {
      method: FoodOfferDeliveryMethod;
      scheduledDate: string;
      scheduledTimeSlot: string;
      notes?: string;
    }
  ): Promise<RestaurantFoodOffer> {
    const response = await api.patch<{ data: { offer: RestaurantFoodOffer } }>(
      `/food-offers/${offerId}/delivery`,
      payload
    );
    return response.data.data.offer;
  },

  async listDonations(): Promise<RestaurantDonation[]> {
    const offers = await this.listFoodOffers();
    return offers.map(mapFoodOfferToDonationCard);
  },

  async submitDonation(draft: DonationDraft): Promise<RestaurantDonation> {
    const storageType: FoodStorageType =
      draft.foodCategory === 'COOKED_MEALS' ? 'HOT_HELD' : 'AMBIENT_SEALED';
    const { offer } = await this.createFoodOffer({
      itemName: draft.foodName,
      foodCategory: draft.foodCategory,
      quantity: draft.quantity,
      unit: draft.unit,
      description: `Surplus ${draft.foodName} prepared for institutional contribution.`,
      preparedAt: new Date(draft.preparedAt).toISOString(),
      availableUntil: new Date(draft.safeUntil).toISOString(),
      storageType,
      storageTemperatureCelsius: storageType === 'HOT_HELD' ? 65 : undefined,
      sealedPackaging: true,
      markedUnsafe: false,
      preferredDeliveryMethod:
        draft.deliveryMethod === 'WE_DELIVER'
          ? 'RESTAURANT_DELIVER'
          : 'INSTITUTION_PICKUP',
      targetNeedId: draft.targetNeedId ?? draft.requestId,
      ...(draft.targetNeedItemId ? { targetNeedItemId: draft.targetNeedItemId } : {}),
      ...(draft.targetInstitutionId
        ? { targetInstitutionId: draft.targetInstitutionId }
        : {}),
    });
    return mapFoodOfferToDonationCard(offer);
  },

  async scheduleDelivery(
    donationId: string,
    schedule: DeliverySchedule
  ): Promise<RestaurantDonation> {
    const updated = await this.coordinateFoodOfferDelivery(donationId, {
      method:
        schedule.method === 'WE_DELIVER'
          ? 'RESTAURANT_DELIVER'
          : 'INSTITUTION_PICKUP',
      scheduledDate: schedule.date,
      scheduledTimeSlot: schedule.timeSlot,
      notes: schedule.notes,
    });
    return mapFoodOfferToDonationCard(updated);
  },
};
