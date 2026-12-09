import api from '../../services/api';
import type {
  ContributionFilterGroup,
  ContributionSourceType,
  InstitutionContributionDetailData,
  InstitutionContributionListData,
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
}): Promise<InstitutionContributionListData> {
  const query: Record<string, string> = {};
  if (params?.statusGroup && params.statusGroup !== 'ALL') {
    query.statusGroup = params.statusGroup;
  }
  if (params?.source) {
    query.source = params.source;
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
