import { api } from './api';
import type {
  AssignmentDetailResponse,
  AssignmentSummary,
  ChecklistResponseItem,
  ChecklistResult,
  DashboardData,
  EvidenceCategory,
  EvidenceItem,
  InspectionHistoryItem,
  InspectionReportDetail,
  OfficerProfileResponse,
  OfficerUser,
  VisitWorkspace,
} from '../types/fieldOfficer';

export async function loginOfficer(email: string, password: string): Promise<{
  user: OfficerUser;
  token: string;
}> {
  const res = await api.post<{
    success: boolean;
    data: { user: OfficerUser; token: string };
  }>('/auth/login', { email, password });
  return res.data.data;
}

export async function verifyOfficerSession(token: string): Promise<OfficerUser> {
  const res = await api.get<{
    success: boolean;
    data: { user: OfficerUser };
  }>('/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data.data.user;
}

export async function fetchOfficerProfile(): Promise<OfficerProfileResponse> {
  const res = await api.get<{ success: boolean; data: OfficerProfileResponse }>(
    '/field-officer/profile'
  );
  return res.data.data;
}

export async function updateOfficerProfile(payload: {
  name?: string;
  phone?: string;
  address?: {
    houseAndStreet?: string;
    city?: string;
    district?: string;
    state?: string;
    pinCode?: string;
  };
}): Promise<OfficerProfileResponse> {
  const res = await api.patch<{ success: boolean; data: OfficerProfileResponse }>(
    '/field-officer/profile',
    payload
  );
  return res.data.data;
}

export async function fetchOfficerOwnDocumentBlob(documentId: string): Promise<Blob> {
  const res = await api.get<Blob>(`/field-officer/profile/documents/${documentId}`, {
    responseType: 'blob',
  });
  return res.data;
}

export async function fetchOfficerDashboard(): Promise<DashboardData> {
  const res = await api.get<{ success: boolean; data: DashboardData }>(
    '/field-officer/dashboard'
  );
  return res.data.data;
}

export async function fetchAssignments(params?: {
  search?: string;
  status?: string;
}): Promise<AssignmentSummary[]> {
  const res = await api.get<{
    success: boolean;
    data: { assignments: AssignmentSummary[] };
  }>('/field-officer/assignments', { params });
  return res.data.data.assignments;
}

export async function fetchAssignmentDetail(
  assignmentId: string
): Promise<AssignmentDetailResponse> {
  const res = await api.get<{ success: boolean; data: AssignmentDetailResponse }>(
    `/field-officer/assignments/${assignmentId}`
  );
  return res.data.data;
}

export async function fetchInstitutionDocumentBlob(
  assignmentId: string,
  documentId: string
): Promise<Blob> {
  const res = await api.get<Blob>(
    `/field-officer/assignments/${assignmentId}/documents/${documentId}`,
    { responseType: 'blob' }
  );
  return res.data;
}

export async function startAssignmentVisit(assignmentId: string): Promise<{
  assignmentStatus: string;
  visitId: string;
  startedAt: string;
}> {
  const res = await api.post<{
    success: boolean;
    data: { assignmentStatus: string; visitId: string; startedAt: string };
  }>(`/field-officer/assignments/${assignmentId}/start`);
  return res.data.data;
}

export async function requestReschedule(
  assignmentId: string,
  payload: { requestedDate?: string; reason: string }
): Promise<void> {
  await api.post(`/field-officer/assignments/${assignmentId}/reschedule-request`, payload);
}

export async function fetchVisitWorkspace(visitId: string): Promise<VisitWorkspace> {
  const res = await api.get<{ success: boolean; data: VisitWorkspace }>(
    `/field-officer/visits/${visitId}`
  );
  return res.data.data;
}

export async function saveVisitChecklist(
  visitId: string,
  payload: {
    checklistResponses: Array<{
      itemId: string;
      observedValue?: string;
      result: ChecklistResult;
      remarks?: string;
      evidenceIds?: string[];
    }>;
    overallObservations?: string;
    issuesIdentified?: string[];
    clarificationRequirements?: string[];
  }
): Promise<ChecklistResponseItem[]> {
  const res = await api.put<{
    success: boolean;
    data: { checklistResponses: ChecklistResponseItem[] };
  }>(`/field-officer/visits/${visitId}/checklist`, payload);
  return res.data.data.checklistResponses;
}

export async function uploadVisitEvidence(
  visitId: string,
  file: File,
  category: EvidenceCategory,
  description: string,
  onProgress?: (percent: number) => void
): Promise<EvidenceItem> {
  const formData = new FormData();
  formData.append('evidenceFile', file);
  formData.append('category', category);
  formData.append('description', description);

  const res = await api.post<{
    success: boolean;
    data: { evidence: EvidenceItem };
  }>(`/field-officer/visits/${visitId}/evidence`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (evt) => {
      if (onProgress && evt.total) {
        onProgress(Math.round((evt.loaded * 100) / evt.total));
      }
    },
  });

  return res.data.data.evidence;
}

export async function deleteVisitEvidence(
  visitId: string,
  evidenceId: string
): Promise<void> {
  await api.delete(`/field-officer/visits/${visitId}/evidence/${evidenceId}`);
}

export async function fetchEvidenceBlob(
  visitId: string,
  evidenceId: string
): Promise<Blob> {
  const res = await api.get<Blob>(
    `/field-officer/visits/${visitId}/evidence/${evidenceId}/file`,
    { responseType: 'blob' }
  );
  return res.data;
}

export async function submitInspectionReport(
  visitId: string,
  payload: {
    overallObservations: string;
    issuesIdentified?: string[];
    clarificationRequirements?: string[];
  }
): Promise<{
  id: string;
  reportCode: string;
  overallOutcome: 'COMPLIANT' | 'ISSUES_FOUND';
  submittedAt: string;
}> {
  const res = await api.post<{
    success: boolean;
    data: {
      report: {
        id: string;
        reportCode: string;
        overallOutcome: 'COMPLIANT' | 'ISSUES_FOUND';
        submittedAt: string;
      };
    };
  }>(`/field-officer/visits/${visitId}/submit`, payload);
  return res.data.data.report;
}

export async function fetchInspectionHistory(
  outcome?: string
): Promise<InspectionHistoryItem[]> {
  const res = await api.get<{
    success: boolean;
    data: { reports: InspectionHistoryItem[] };
  }>('/field-officer/history', { params: outcome ? { outcome } : undefined });
  return res.data.data.reports;
}

export async function fetchReportDetail(
  reportId: string
): Promise<InspectionReportDetail> {
  const res = await api.get<{
    success: boolean;
    data: { report: InspectionReportDetail };
  }>(`/field-officer/reports/${reportId}`);
  return res.data.data.report;
}

export async function downloadReportPdfBlob(reportId: string): Promise<Blob> {
  const res = await api.get<Blob>(`/field-officer/reports/${reportId}/pdf`, {
    responseType: 'blob',
  });
  return res.data;
}

export async function registerFieldOfficerAccount(formData: FormData): Promise<{
  message: string;
  user: OfficerUser;
}> {
  const res = await api.post<{
    success: boolean;
    message: string;
    data: { user: OfficerUser };
  }>('/field-officer/auth/register', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return {
    message: res.data.message,
    user: res.data.data.user,
  };
}

export async function verifyOfficerEmailApi(payload: {
  email?: string;
  otp?: string;
  token?: string;
}): Promise<{ message: string; email: string }> {
  const res = await api.post<{
    success: boolean;
    message: string;
    data: { user: { email: string } };
  }>('/auth/verify-email', payload);
  return {
    message: res.data.message,
    email: res.data.data.user.email,
  };
}

export async function resendOfficerVerificationApi(email: string): Promise<{
  message: string;
  cooldownSeconds: number;
}> {
  const res = await api.post<{
    success: boolean;
    message: string;
    data: { cooldownSeconds: number };
  }>('/auth/resend-verification', { email });
  return {
    message: res.data.message,
    cooldownSeconds: res.data.data.cooldownSeconds ?? 60,
  };
}

export interface OfficerSupportTicket {
  id: string;
  category: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  adminNotes: string | null;
  createdAt: string;
}

export async function fetchMyOfficerSupportTicketsApi(): Promise<OfficerSupportTicket[]> {
  const res = await api.get<{
    success: boolean;
    data: { tickets: OfficerSupportTicket[] };
  }>('/support/tickets/my');
  return res.data.data.tickets ?? [];
}

export async function createOfficerSupportTicketApi(payload: {
  category: string;
  subject: string;
  message: string;
}): Promise<OfficerSupportTicket> {
  const res = await api.post<{
    success: boolean;
    data: { ticket: OfficerSupportTicket };
  }>('/support/tickets', payload);
  return res.data.data.ticket;
}
