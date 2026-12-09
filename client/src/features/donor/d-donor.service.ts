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
  SaveOnboardingPayload,
  SpecialOccasionRequestPreview,
  SubmitDonationDraft,
  VerifiedInstitutionPreview,
} from './d-donor.types';

export interface DonorWorkspaceSnapshot {
  onboarding: DonorOnboardingState;
  needs: DonorNeedPreview[];
  institutions: VerifiedInstitutionPreview[];
  communities: DonorCommunityPreview[];
  drives: CommunityDrivePreview[];
  donations: DonorDonationPreview[];
  occasionRequests: SpecialOccasionRequestPreview[];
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
  userId?: string
): Promise<DonorWorkspaceSnapshot> {
  const response = await api.get<{ data: DonorWorkspaceSnapshot }>(
    '/donor/workspace'
  );
  const snapshot = response.data.data;
  setCachedOnboardingState(userId, snapshot.onboarding);
  return snapshot;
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
  need: DonorNeedPreview;
}> {
  const response = await api.post<{
    data: { donation: DonorDonationPreview; need: DonorNeedPreview };
  }>('/donations', draft);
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
