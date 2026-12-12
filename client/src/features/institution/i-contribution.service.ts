import api from '../../services/api';
import type {
  ContributionFilterGroup,
  ContributionSourceType,
  DonationKind,
  InstitutionContributionDetailData,
  InstitutionContributionListData,
  InstitutionHistoryData,
  InstitutionRequestHistoryGroup,
} from './i-contribution.types';

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  code?: string;
  data?: T;
}

export async function fetchInstitutionContributions(params?: {
  statusGroup?: ContributionFilterGroup;
  source?: ContributionSourceType;
  donationKind?: DonationKind;
}): Promise<InstitutionContributionListData> {
  const query: Record<string, string> = {};
  if (params?.statusGroup && params.statusGroup !== 'ALL') {
    query.statusGroup = params.statusGroup;
  }
  if (params?.source) {
    query.source = params.source;
  }
  if (params?.donationKind) {
    query.donationKind = params.donationKind;
  }

  const response = await api.get<ApiEnvelope<InstitutionContributionListData>>(
    '/institutions/contributions',
    { params: query }
  );
  const body = response.data;

  if (!body?.success || !body.data) {
    throw new Error(
      body?.message || 'Unexpected response while loading incoming contributions.'
    );
  }

  return body.data;
}

export async function fetchInstitutionContributionById(
  contributionId: string
): Promise<InstitutionContributionDetailData> {
  const response = await api.get<ApiEnvelope<InstitutionContributionDetailData>>(
    `/institutions/contributions/${contributionId}`
  );
  const body = response.data;

  if (!body?.success || !body.data?.contribution) {
    throw new Error(
      body?.message || 'Unexpected response while loading contribution details.'
    );
  }

  return body.data;
}

export async function acceptInstitutionContribution(
  contributionId: string
): Promise<InstitutionContributionDetailData> {
  const response = await api.patch<ApiEnvelope<InstitutionContributionDetailData>>(
    `/institutions/contributions/${contributionId}/accept`
  );
  const body = response.data;

  if (!body?.success || !body.data?.contribution) {
    throw new Error(
      body?.message || 'Unexpected response while accepting contribution.'
    );
  }

  return body.data;
}

export async function cancelInstitutionContribution(
  contributionId: string
): Promise<InstitutionContributionDetailData> {
  const response = await api.patch<ApiEnvelope<InstitutionContributionDetailData>>(
    `/institutions/contributions/${contributionId}/cancel`
  );
  const body = response.data;
  if (!body?.success || !body.data?.contribution) {
    throw new Error(body?.message || 'Unexpected response while cancelling contribution.');
  }
  return body.data;
}

export async function rejectInstitutionContribution(
  contributionId: string,
  rejectionReason: string
): Promise<InstitutionContributionDetailData> {
  const response = await api.patch<ApiEnvelope<InstitutionContributionDetailData>>(
    `/institutions/contributions/${contributionId}/reject`,
    { rejectionReason }
  );
  const body = response.data;

  if (!body?.success || !body.data?.contribution) {
    throw new Error(
      body?.message || 'Unexpected response while rejecting contribution.'
    );
  }

  return body.data;
}

export async function recordContributionDelivery(
  contributionId: string,
  payload: { method?: string; notes?: string } = {}
): Promise<InstitutionContributionDetailData> {
  const response = await api.patch<ApiEnvelope<InstitutionContributionDetailData>>(
    `/institutions/contributions/${contributionId}/delivery`,
    payload
  );
  const body = response.data;

  if (!body?.success || !body.data?.contribution) {
    throw new Error(
      body?.message || 'Unexpected response while recording delivery.'
    );
  }

  return body.data;
}

export async function confirmContributionReceipt(
  contributionId: string,
  payload: { receivedQuantity: number; receiptNotes?: string }
): Promise<InstitutionContributionDetailData> {
  const response = await api.patch<ApiEnvelope<InstitutionContributionDetailData>>(
    `/institutions/contributions/${contributionId}/confirm-receipt`,
    payload
  );
  const body = response.data;

  if (!body?.success || !body.data?.contribution) {
    throw new Error(
      body?.message || 'Unexpected response while confirming physical receipt.'
    );
  }

  return body.data;
}

export async function fetchInstitutionHistory(): Promise<InstitutionHistoryData> {
  const response = await api.get<ApiEnvelope<InstitutionHistoryData>>(
    '/institutions/history'
  );
  const body = response.data;

  if (!body?.success || !body.data) {
    throw new Error(
      body?.message || 'Unexpected response while loading institution history.'
    );
  }

  return body.data;
}

export async function fetchInstitutionRequestHistory(
  needId: string
): Promise<InstitutionRequestHistoryGroup> {
  const response = await api.get<
    ApiEnvelope<{ requestHistory: InstitutionRequestHistoryGroup }>
  >(`/institutions/needs/${needId}/history`);
  const body = response.data;

  if (!body?.success || !body.data?.requestHistory) {
    throw new Error(
      body?.message || 'Unexpected response while loading request history.'
    );
  }

  return body.data.requestHistory;
}
