import api from '../../services/api';
import type {
  AdminDecisionPayload,
  AdminStatusFilter,
  AssignOfficerPayload,
  OfficersApiResponse,
  ReviewerVerificationApplication,
  ScheduleVisitPayload,
  SubmitInspectionPayload,
  VerificationApplicationDetailApiResponse,
  VerificationApplicationsApiResponse,
  VerificationOfficerSummary,
} from './i-verification.types';

export async function listVerificationOfficers(): Promise<
  VerificationOfficerSummary[]
> {
  const response = await api.get<OfficersApiResponse>('/verification/officers');
  const body = response.data;
  if (!body?.success || !body.data) {
    throw new Error(body?.message || 'Unable to load verification officers.');
  }
  return body.data.officers;
}

export async function listAdminVerificationApplications(
  status: AdminStatusFilter = 'ALL',
  search = ''
): Promise<ReviewerVerificationApplication[]> {
  const response = await api.get<VerificationApplicationsApiResponse>(
    '/verification/applications',
    {
      params: {
        status,
        ...(search.trim() ? { search: search.trim() } : {}),
      },
    }
  );
  const body = response.data;
  if (!body?.success || !body.data) {
    throw new Error(
      body?.message || 'Unable to load institution verification applications.'
    );
  }
  return body.data.applications;
}

export async function listAssignedOfficerApplications(): Promise<
  ReviewerVerificationApplication[]
> {
  const response = await api.get<VerificationApplicationsApiResponse>(
    '/verification/assigned'
  );
  const body = response.data;
  if (!body?.success || !body.data) {
    throw new Error(
      body?.message || 'Unable to load assigned verification applications.'
    );
  }
  return body.data.applications;
}

export async function fetchVerificationApplicationDetail(
  institutionId: string
): Promise<ReviewerVerificationApplication> {
  const response = await api.get<VerificationApplicationDetailApiResponse>(
    `/verification/applications/${institutionId}`
  );
  const body = response.data;
  if (!body?.success || !body.data?.application) {
    throw new Error(
      body?.message || 'Unable to load institution application detail.'
    );
  }
  return body.data.application;
}

export async function assignVerificationOfficer(
  payload: AssignOfficerPayload
): Promise<ReviewerVerificationApplication> {
  const response = await api.post<VerificationApplicationDetailApiResponse>(
    '/verification/assign',
    payload
  );
  const body = response.data;
  if (!body?.success || !body.data?.application) {
    throw new Error(body?.message || 'Unable to assign field officer.');
  }
  return body.data.application;
}

export async function schedulePhysicalVisit(
  institutionId: string,
  payload: ScheduleVisitPayload
): Promise<ReviewerVerificationApplication> {
  const response = await api.patch<VerificationApplicationDetailApiResponse>(
    `/verification/applications/${institutionId}/visit`,
    payload
  );
  const body = response.data;
  if (!body?.success || !body.data?.application) {
    throw new Error(
      body?.message || 'Unable to update physical verification visit schedule.'
    );
  }
  return body.data.application;
}

export async function submitInspectionReport(
  payload: SubmitInspectionPayload
): Promise<ReviewerVerificationApplication> {
  const response = await api.post<VerificationApplicationDetailApiResponse>(
    '/verification/inspection',
    payload
  );
  const body = response.data;
  if (!body?.success || !body.data?.application) {
    throw new Error(body?.message || 'Unable to submit inspection report.');
  }
  return body.data.application;
}

export async function recordAdminVerificationDecision(
  institutionId: string,
  payload: AdminDecisionPayload
): Promise<ReviewerVerificationApplication> {
  const response = await api.patch<VerificationApplicationDetailApiResponse>(
    `/verification/${institutionId}/decision`,
    payload
  );
  const body = response.data;
  if (!body?.success || !body.data?.application) {
    throw new Error(
      body?.message || 'Unable to record administrative verification decision.'
    );
  }
  return body.data.application;
}
