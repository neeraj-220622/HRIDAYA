import api from '../../services/api';
import { parseAuthServiceError } from '../../services/auth.service';
import type {
  CommunityDrivePreview,
  CreateCommunityDraft,
  CreateDriveDraft,
  CreateOccasionDraft,
  DeliveryMethod,
  DonorCommunityPreview,
  DonorDonationPreview,
  DonorNeedPreview,
  DonorOnboardingProfile,
  DonorOnboardingState,
  NearbyInstitutionsQuery,
  NearbyInstitutionsResponse,
  SaveOnboardingPayload,
  SpecialOccasionRequestPreview,
  SubmitDonationDraft,
  VerifiedInstitutionPreview,
} from './d-donor.types';

export interface DonorWorkspaceSnapshot {
  onboarding: DonorOnboardingState;
  donorLocation?: { latitude: number; longitude: number } | null;
  needs: DonorNeedPreview[];
  institutions: VerifiedInstitutionPreview[];
  communities: DonorCommunityPreview[];
  drives: CommunityDrivePreview[];
  donations: DonorDonationPreview[];
  occasionRequests: SpecialOccasionRequestPreview[];
}

export function formatDonorDistance(
  distanceKm?: number | null,
  distanceLabel?: string,
  distanceAccuracy?: 'EXACT' | 'APPROXIMATE' | null
): string {
  if (typeof distanceKm === 'number' && Number.isFinite(distanceKm)) {
    const distance = distanceLabel && distanceLabel.trim()
      ? distanceLabel
      : distanceKm < 1
        ? `${Math.max(1, Math.round(distanceKm * 1000))} m`
        : `${Number(distanceKm.toFixed(1))} km`;
    return distanceAccuracy === 'APPROXIMATE'
      ? `Approximately ${distance} away`
      : `${distance} away`;
  }
  return 'Distance unavailable';
}

const donorOnboardingCache = new Map<string, DonorOnboardingState>();

export function getDonorOnboardingState(userId?: string): DonorOnboardingState {
  if (!userId) {
    return { resolved: false, skipped: false };
  }
  return (
    donorOnboardingCache.get(userId) ?? {
      resolved: false,
      skipped: false,
    }
  );
}

export function setCachedOnboardingState(
  userId: string | undefined,
  state: DonorOnboardingState
): void {
  if (userId) {
    donorOnboardingCache.set(userId, state);
  }
}

export function saveDonorOnboardingProfile(
  userId: string,
  profile: DonorOnboardingProfile
): void {
  donorOnboardingCache.set(userId, {
    resolved: true,
    skipped: false,
    profile,
  });
}

export function skipDonorOnboarding(userId: string): void {
  const current = donorOnboardingCache.get(userId);
  donorOnboardingCache.set(userId, {
    resolved: true,
    skipped: true,
    profile: current?.profile,
  });
}

export function clearDonorOnboarding(userId?: string): void {
  if (userId) {
    donorOnboardingCache.delete(userId);
  }
}

export function getDonorApiErrorMessage(
  error: unknown,
  fallback = 'Unable to complete donor request.'
): string {
  return parseAuthServiceError(error, fallback).message;
}

export async function fetchDonorOnboarding(
  userId?: string
): Promise<DonorOnboardingState> {
  const response = await api.get<{ data: DonorOnboardingState }>(
    '/donor/onboarding'
  );
  const state = response.data.data;
  setCachedOnboardingState(userId, state);
  return state;
}

export async function saveDonorOnboardingApi(
  userId: string | undefined,
  payload: SaveOnboardingPayload
): Promise<DonorOnboardingState> {
  const response = await api.put<{ data: DonorOnboardingState }>(
    '/donor/onboarding',
    payload
  );
  const state = response.data.data;
  setCachedOnboardingState(userId, state);
  return state;
}

export async function skipDonorOnboardingApi(
  userId: string | undefined
): Promise<DonorOnboardingState> {
  const response = await api.post<{ data: DonorOnboardingState }>(
    '/donor/onboarding/skip'
  );
  const state = response.data.data;
  setCachedOnboardingState(userId, state);
  return state;
}

export async function loadDonorWorkspaceSnapshot(
  userId?: string,
  coords?: { lat?: number; lng?: number }
): Promise<DonorWorkspaceSnapshot> {
  const response = await api.get<{ data: DonorWorkspaceSnapshot }>(
    '/donor/workspace',
    {
      params:
        typeof coords?.lat === 'number' && typeof coords?.lng === 'number'
          ? { lat: coords.lat, lng: coords.lng }
          : undefined,
    }
  );
  const snapshot = response.data.data;
  setCachedOnboardingState(userId, snapshot.onboarding);
  return snapshot;
}

export async function updateDonorLocationApi(payload: {
  latitude: number;
  longitude: number;
  city?: string;
  locationLabel?: string;
}): Promise<{
  latitude: number;
  longitude: number;
  city: string | null;
  locationLabel: string | null;
}> {
  const response = await api.patch<{
    data: {
      latitude: number;
      longitude: number;
      city: string | null;
      locationLabel: string | null;
    };
  }>('/donor/location', payload);
  return response.data.data;
}

export async function fetchNeedByIdApi(
  needId: string,
  coords?: { lat?: number; lng?: number }
): Promise<DonorNeedPreview> {
  const response = await api.get<{ data: { need: DonorNeedPreview } }>(
    `/needs/${needId}`,
    {
      params:
        typeof coords?.lat === 'number' && typeof coords?.lng === 'number'
          ? { lat: coords.lat, lng: coords.lng }
          : undefined,
    }
  );
  return response.data.data.need;
}

export async function fetchDonationByIdApi(
  donationId: string
): Promise<DonorDonationPreview> {
  const response = await api.get<{ data: { donation: DonorDonationPreview } }>(
    `/donations/${donationId}`
  );
  return response.data.data.donation;
}

export async function fetchNeedsApi(): Promise<DonorNeedPreview[]> {
  const response = await api.get<{ data: { needs: DonorNeedPreview[] } }>(
    '/needs'
  );
  return response.data.data.needs;
}

export async function fetchMyDonationsApi(): Promise<DonorDonationPreview[]> {
  const response = await api.get<{ data: { donations: DonorDonationPreview[] } }>(
    '/donations/my'
  );
  return response.data.data.donations;
}

export async function submitDonationApi(draft: SubmitDonationDraft): Promise<{
  donation: DonorDonationPreview;
  need: DonorNeedPreview | null;
  deduplicated?: boolean;
}> {
  const idempotencyKey =
    draft.idempotencyKey?.trim() ||
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const headers: Record<string, string> = {
    'Idempotency-Key': idempotencyKey,
  };

  if (draft.donationKind === 'DIRECT_OFFER' && draft.photoFile) {
    const formData = new FormData();
    formData.append('donationKind', 'DIRECT_OFFER');
    formData.append('institutionId', draft.institutionId);
    formData.append('itemName', draft.itemName);
    formData.append('category', draft.category);
    formData.append('quantity', String(draft.quantity));
    formData.append('unit', draft.unit);
    formData.append('description', draft.description);
    formData.append('preferredDeliveryMethod', draft.preferredDeliveryMethod);
    formData.append('contributionType', draft.contributionType);
    if (draft.communityId) formData.append('communityId', draft.communityId);
    if (draft.note) formData.append('note', draft.note);
    formData.append('idempotencyKey', idempotencyKey);
    formData.append('photo', draft.photoFile);

    const response = await api.post<{
      data: {
        donation: DonorDonationPreview;
        need: DonorNeedPreview | null;
        deduplicated?: boolean;
      };
    }>('/donations', formData, {
      headers: {
        ...headers,
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data.data;
  }

  const payload =
    draft.donationKind === 'DIRECT_OFFER'
      ? {
          donationKind: 'DIRECT_OFFER' as const,
          institutionId: draft.institutionId,
          itemName: draft.itemName,
          category: draft.category,
          quantity: draft.quantity,
          unit: draft.unit,
          description: draft.description,
          preferredDeliveryMethod: draft.preferredDeliveryMethod,
          contributionType: draft.contributionType,
          communityId: draft.communityId,
          note: draft.note,
          idempotencyKey,
        }
      : {
          donationKind: 'NEED_FULFILMENT' as const,
          needId: draft.needId,
          ...(draft.needItemId ? { needItemId: draft.needItemId } : {}),
          ...(draft.unit ? { unit: draft.unit } : {}),
          quantity: draft.quantity,
          ...(draft.preferredDeliveryMethod
            ? { preferredDeliveryMethod: draft.preferredDeliveryMethod }
            : {}),
          contributionType: draft.contributionType,
          communityId: draft.communityId,
          note: draft.note,
          idempotencyKey,
        };

  const response = await api.post<{
    data: {
      donation: DonorDonationPreview;
      need: DonorNeedPreview | null;
      deduplicated?: boolean;
    };
  }>('/donations', payload, { headers });
  return response.data.data;
}

export async function scheduleDeliveryApi(
  donationId: string,
  payload: {
    method: DeliveryMethod;
    scheduledDate: string;
    scheduledTimeSlot: string;
  }
): Promise<DonorDonationPreview> {
  const response = await api.patch<{
    data: { donation: DonorDonationPreview };
  }>(`/donations/${donationId}/delivery`, payload);
  return response.data.data.donation;
}

export async function confirmReceiptApi(
  donationId: string
): Promise<DonorDonationPreview> {
  const response = await api.patch<{
    data: { donation: DonorDonationPreview };
  }>(`/donations/${donationId}/receipt`);
  return response.data.data.donation;
}

export async function fetchCommunityDetailsApi(communityId: string): Promise<{
  community: DonorCommunityPreview;
  donations: DonorDonationPreview[];
}> {
  const response = await api.get<{
    data: {
      community: DonorCommunityPreview;
      donations: DonorDonationPreview[];
    };
  }>(`/communities/${communityId}`);
  return response.data.data;
}

export async function fetchCommunityDonationsApi(
  communityId: string
): Promise<DonorDonationPreview[]> {
  const response = await api.get<{ data: { donations: DonorDonationPreview[] } }>(
    `/communities/${communityId}/donations`
  );
  return response.data.data.donations;
}

export async function createCommunityApi(
  draft: CreateCommunityDraft
): Promise<DonorCommunityPreview> {
  const response = await api.post<{
    data: { community: DonorCommunityPreview };
  }>('/communities', draft);
  return response.data.data.community;
}

export async function joinCommunityApi(
  communityId: string
): Promise<DonorCommunityPreview> {
  const response = await api.post<{
    data: { community: DonorCommunityPreview };
  }>(`/communities/${communityId}/join`);
  return response.data.data.community;
}

export async function updateCommunityMemberApi(
  communityId: string,
  memberId: string,
  status: 'ACTIVE' | 'REJECTED' | 'REMOVED'
): Promise<DonorCommunityPreview> {
  const response = await api.patch<{
    data: { community: DonorCommunityPreview };
  }>(`/communities/${communityId}/members/${memberId}`, { status });
  return response.data.data.community;
}

export async function createDriveApi(
  draft: CreateDriveDraft
): Promise<CommunityDrivePreview> {
  const response = await api.post<{ data: { drive: CommunityDrivePreview } }>(
    '/donor/drives',
    draft
  );
  return response.data.data.drive;
}

export async function addDriveInventoryApi(
  driveId: string,
  addedItems: number
): Promise<CommunityDrivePreview> {
  const response = await api.patch<{ data: { drive: CommunityDrivePreview } }>(
    `/donor/drives/${driveId}/inventory`,
    { addedItems }
  );
  return response.data.data.drive;
}

export async function scheduleDrivePickupApi(
  driveId: string,
  scheduledDate: string,
  timeWindow: string
): Promise<CommunityDrivePreview> {
  const response = await api.patch<{ data: { drive: CommunityDrivePreview } }>(
    `/donor/drives/${driveId}/pickup`,
    { scheduledDate, timeWindow }
  );
  return response.data.data.drive;
}

export async function completeDriveApi(
  driveId: string
): Promise<CommunityDrivePreview> {
  const response = await api.patch<{ data: { drive: CommunityDrivePreview } }>(
    `/donor/drives/${driveId}/complete`
  );
  return response.data.data.drive;
}

export async function createOccasionApi(
  draft: CreateOccasionDraft
): Promise<SpecialOccasionRequestPreview> {
  const response = await api.post<{
    data: { occasionRequest: SpecialOccasionRequestPreview };
  }>('/donor/occasions', draft);
  return response.data.data.occasionRequest;
}

export async function fetchNearbyInstitutionsApi(
  query: NearbyInstitutionsQuery
): Promise<NearbyInstitutionsResponse> {
  const params: Record<string, string | number> = {};
  if (typeof query.lat === 'number' && typeof query.lng === 'number') {
    params.lat = query.lat;
    params.lng = query.lng;
  }
  if (query.radiusKm !== undefined) {
    params.radiusKm = query.radiusKm;
  }
  if (query.institutionType) {
    params.institutionType = query.institutionType;
  }
  if (query.search && query.search.trim()) {
    params.search = query.search.trim();
  }

  try {
    const response = await api.get<{ data: NearbyInstitutionsResponse }>(
      '/donor/institutions/nearby',
      { params }
    );
    return response.data.data;
  } catch (err) {
    throw new Error(
      getDonorApiErrorMessage(
        err,
        'Unable to load nearby verified institutions.'
      )
    );
  }
}
