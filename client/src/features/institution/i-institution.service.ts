import axios from 'axios';
import api from '../../services/api';
import {
  INSTITUTION_DOCUMENT_MAX_BYTES,
  type InstitutionApiResponse,
  type InstitutionApplication,
  type InstitutionDashboardApiResponse,
  type InstitutionDashboardData,
  type InstitutionDocumentCategory,
  type InstitutionDocumentUploadResponse,
  type InstitutionOnboardingPayload,
  type UploadedDocumentRecord,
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

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];
const ALLOWED_MIME_SET = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

export function formatDocumentSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateClientDocumentFile(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  const hasAllowedExtension = ALLOWED_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );
  const normalizedMime = file.type.trim().toLowerCase();

  if (!hasAllowedExtension || (normalizedMime && !ALLOWED_MIME_SET.has(normalizedMime))) {
    return 'Unsupported file format. Please upload a PDF, JPG, or PNG file.';
  }

  if (file.size === 0) {
    return 'The selected file is empty. Please choose a valid document.';
  }

  if (file.size > INSTITUTION_DOCUMENT_MAX_BYTES) {
    return 'File exceeds the 5 MB limit. Please upload a smaller PDF, JPG, or PNG file.';
  }

  return null;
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
        'Only registered institution representative accounts can perform this action.',
    };
  }

  if (status === 404) {
    return {
      status,
      code: payload.code,
      message:
        payload.message || 'Requested institution resource could not be found.',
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

export async function uploadInstitutionDocument(
  category: InstitutionDocumentCategory,
  file: File
): Promise<UploadedDocumentRecord> {
  const formData = new FormData();
  formData.append('category', category);
  formData.append('file', file);

  const response = await api.post<InstitutionDocumentUploadResponse>(
    '/institutions/documents/upload',
    formData,
    {
      timeout: 30000,
      headers: {
        'Content-Type': undefined,
      },
    }
  );

  const body = response.data;
  if (!body?.success || !body.data?.document) {
    throw new Error(
      body?.message || 'Unexpected response while uploading verification document.'
    );
  }

  return body.data.document;
}

export async function deleteInstitutionDocument(documentId: string): Promise<void> {
  await api.delete(`/institutions/documents/${documentId}`);
}

export async function reuploadInstitutionDocument(
  documentId: string,
  file: File
): Promise<UploadedDocumentRecord> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<InstitutionDocumentUploadResponse>(
    `/institutions/documents/${documentId}/reupload`,
    formData,
    {
      timeout: 30000,
      headers: {
        'Content-Type': undefined,
      },
    }
  );

  const body = response.data;
  if (!body?.success || !body.data?.document) {
    throw new Error(
      body?.message || 'Unexpected response while re-uploading verification document.'
    );
  }

  return body.data.document;
}

export async function fetchPrivateDocumentObjectUrl(
  contentPath: string
): Promise<{ objectUrl: string; mimeType: string }> {
  const normalizedPath = contentPath.startsWith('/api/')
    ? contentPath.slice(4)
    : contentPath;

  const response = await api.get<Blob>(normalizedPath, {
    responseType: 'blob',
    timeout: 20000,
  });

  const mimeType =
    response.data.type ||
    (response.headers['content-type'] as string | undefined) ||
    'application/octet-stream';

  return {
    objectUrl: URL.createObjectURL(response.data),
    mimeType,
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

export async function fetchInstitutionDashboard(): Promise<InstitutionDashboardData> {
  const response = await api.get<InstitutionDashboardApiResponse>(
    '/institutions/dashboard'
  );
  const body = response.data;

  if (!body?.success || !body.data?.institution) {
    throw new Error(
      body?.message || 'Unexpected response while loading institution dashboard.'
    );
  }

  return body.data;
}

export async function decideInstitutionOccasionRequest(
  occasionId: string,
  decision: 'APPROVED' | 'REJECTED',
  remarks?: string
): Promise<InstitutionDashboardData['occasionRequests'][number]> {
  const response = await api.patch<{
    data: { occasionRequest: InstitutionDashboardData['occasionRequests'][number] };
  }>(`/institutions/occasions/${occasionId}/decision`, { decision, remarks });
  return response.data.data.occasionRequest;
}

export interface UpdateInstitutionProfilePayload {
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  residentCapacity?: number;
  representativeDesignation?: string;
  representativeContactPhone?: string;
}

export async function updateInstitutionProfile(
  payload: UpdateInstitutionProfilePayload
): Promise<InstitutionApplication> {
  const response = await api.patch<InstitutionApiResponse>(
    '/institutions/profile',
    payload
  );
  const body = response.data;

  if (!body?.success || !body.data?.institution) {
    throw new Error(
      body?.message || 'Unexpected response while updating institution profile.'
    );
  }

  return body.data.institution;
}

export interface RequestVisitReschedulePayload {
  preferredDate: string;
  preferredTime: string;
  reason: string;
}

export async function acknowledgeMyInstitutionVisit(): Promise<InstitutionApplication> {
  const response = await api.patch<InstitutionApiResponse>(
    '/institutions/me/visit/acknowledge'
  );
  const body = response.data;

  if (!body?.success || !body.data?.institution) {
    throw new Error(
      body?.message || 'Unexpected response while acknowledging verification visit.'
    );
  }

  return body.data.institution;
}

export async function requestMyInstitutionVisitReschedule(
  payload: RequestVisitReschedulePayload
): Promise<InstitutionApplication> {
  const response = await api.patch<InstitutionApiResponse>(
    '/institutions/me/visit/reschedule',
    payload
  );
  const body = response.data;

  if (!body?.success || !body.data?.institution) {
    throw new Error(
      body?.message || 'Unexpected response while submitting reschedule request.'
    );
  }

  return body.data.institution;
}
