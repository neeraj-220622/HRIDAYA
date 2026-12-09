import axios from 'axios';
import api from '../../services/api';
import type {
  InstitutionApiResponse,
  InstitutionApplication,
  InstitutionOnboardingPayload,
} from './i-institution.types';

export interface InstitutionServiceError {
  message: string;
  status?: number;
  code?: string;
  fieldErrors?: Record<string, string>;
}

interface RawApiErrorPayload {
  message?: string;
  code?: string;
  errors?: Array<{ field?: string; message?: string }>;
}

export function parseInstitutionServiceError(
  error: unknown,
  fallbackMessage = 'Unable to complete institution onboarding request.'
): InstitutionServiceError {
  if (!axios.isAxiosError(error)) {
    if (error instanceof Error && error.message) {
      return { message: error.message };
    }
    return { message: fallbackMessage };
  }

  if (!error.response) {
    return {
      message:
        'Unable to reach the HRIDAYA server. Please ensure the backend service is running.',
    };
  }

  const { status, data } = error.response;
  const payload = (
    typeof data === 'object' && data !== null ? data : {}
  ) as RawApiErrorPayload;

  const fieldErrors: Record<string, string> = {};
  if (Array.isArray(payload.errors)) {
    for (const issue of payload.errors) {
      if (issue.field && issue.message && !fieldErrors[issue.field]) {
        fieldErrors[issue.field] = issue.message;
      }
    }
  }

  const detailText = Object.values(fieldErrors).join(' ');

  if (status === 400) {
    return {
      status,
      code: payload.code,
      fieldErrors,
      message:
        detailText ||
        payload.message ||
        'Please review the highlighted institution details and try again.',
    };
  }

  if (status === 401) {
    return {
      status,
      code: payload.code,
      message:
        payload.message || 'Your session has expired. Please sign in again to continue.',
    };
  }

  if (status === 403) {
    return {
      status,
      code: payload.code,
      message:
        payload.message ||
        'Only registered institution representative accounts can submit institution onboarding.',
    };
  }

  if (status === 404) {
    return {
      status,
      code: payload.code,
      message:
        'Institution onboarding endpoint is not mounted on the backend server yet (HTTP 404).',
    };
  }

  if (status === 409) {
    return {
      status,
      code: payload.code,
      message:
        payload.message ||
        'An active institution onboarding application already exists for your account.',
    };
  }

  return {
    status,
    code: payload.code,
    fieldErrors,
    message: detailText || payload.message || fallbackMessage,
  };
}

export async function submitInstitutionOnboarding(
  payload: InstitutionOnboardingPayload
): Promise<InstitutionApplication> {
  const response = await api.post<InstitutionApiResponse>(
    '/institutions/register',
    payload
  );
  const body = response.data;

  if (!body?.success || !body.data?.institution) {
    throw new Error(
      body?.message || 'Unexpected response while submitting institution application.'
    );
  }

  return body.data.institution;
}

export async function fetchMyInstitutionApplication(): Promise<InstitutionApplication | null> {
  const response = await api.get<InstitutionApiResponse>('/institutions/me');
  const body = response.data;

  if (!body?.success || !body.data) {
    throw new Error(
      body?.message || 'Unexpected response while loading institution profile.'
    );
  }

  return body.data.institution;
}
