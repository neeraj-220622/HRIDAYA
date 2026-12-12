import api from '../../services/api';
import type {
  CloseNeedPayload,
  CreateNeedPayload,
  EligibleRestaurantOption,
  InstitutionNeed,
  InstitutionNeedDetailData,
  InstitutionNeedListData,
  UpdateNeedPayload,
} from './i-need.types';

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  code?: string;
  data?: T;
}

export async function createInstitutionNeed(
  payload: CreateNeedPayload
): Promise<InstitutionNeed> {
  const response = await api.post<ApiEnvelope<{ need: InstitutionNeed }>>(
    '/institutions/needs',
    payload
  );
  const body = response.data;

  if (!body?.success || !body.data?.need) {
    throw new Error(
      body?.message || 'Unexpected response while creating institutional requirement.'
    );
  }

  return body.data.need;
}

export async function fetchInstitutionNeeds(params?: {
  status?: string;
  category?: string;
  urgency?: string;
}): Promise<InstitutionNeedListData> {
  const query: Record<string, string> = {};
  if (params?.status && params.status !== 'ALL') {
    query.status = params.status;
  }
  if (params?.category) {
    query.category = params.category;
  }
  if (params?.urgency) {
    query.urgency = params.urgency;
  }

  const response = await api.get<ApiEnvelope<InstitutionNeedListData>>(
    '/institutions/needs',
    { params: query }
  );
  const body = response.data;

  if (!body?.success || !body.data) {
    throw new Error(
      body?.message || 'Unexpected response while loading institutional requirements.'
    );
  }

  return body.data;
}

export async function fetchInstitutionNeedById(
  needId: string
): Promise<InstitutionNeedDetailData> {
  const response = await api.get<ApiEnvelope<InstitutionNeedDetailData>>(
    `/institutions/needs/${needId}`
  );
  const body = response.data;

  if (!body?.success || !body.data?.need) {
    throw new Error(
      body?.message || 'Unexpected response while loading requirement details.'
    );
  }

  return body.data;
}

export async function updateInstitutionNeed(
  needId: string,
  payload: UpdateNeedPayload
): Promise<InstitutionNeed> {
  const response = await api.patch<ApiEnvelope<{ need: InstitutionNeed }>>(
    `/institutions/needs/${needId}`,
    payload
  );
  const body = response.data;

  if (!body?.success || !body.data?.need) {
    throw new Error(
      body?.message || 'Unexpected response while updating institutional requirement.'
    );
  }

  return body.data.need;
}

export async function closeInstitutionNeed(
  needId: string,
  payload: CloseNeedPayload = {}
): Promise<InstitutionNeed> {
  const response = await api.patch<ApiEnvelope<{ need: InstitutionNeed }>>(
    `/institutions/needs/${needId}/close`,
    payload
  );
  const body = response.data;

  if (!body?.success || !body.data?.need) {
    throw new Error(
      body?.message || 'Unexpected response while closing institutional requirement.'
    );
  }

  return body.data.need;
}

export async function fetchEligibleRestaurants(
  search?: string
): Promise<EligibleRestaurantOption[]> {
  const response = await api.get<
    ApiEnvelope<{ restaurants: EligibleRestaurantOption[] }>
  >('/institutions/eligible-restaurants', {
    params: search?.trim() ? { search: search.trim() } : undefined,
  });
  const body = response.data;
  if (!body?.success || !body.data?.restaurants) {
    throw new Error(body?.message || 'Unable to load eligible restaurants.');
  }
  return body.data.restaurants;
}
