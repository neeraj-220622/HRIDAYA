import axios from 'axios';
import type {
  AdminApiResult,
  AdminComplaintRow,
  AdminDonationRow,
  AdminFoodOfferRow,
  AdminNeedRow,
  AdminOverviewData,
  AdminReportsData,
  FieldOfficerProfile,
  InspectionAssignment,
  InspectionReportSummary,
  InstitutionApplication,
  InstitutionVerificationStatus,
  PlatformUserRow,
  RestaurantApplication,
  RestaurantApplicationStatus,
  UserRole,
} from '../types/admin';
import api from './api';
import { parseAdminApiError } from './auth.service';

async function executeAdminRequest<T>(
  endpoint: string,
  fn: () => Promise<T>
): Promise<AdminApiResult<T>> {
  try {
    const data = await fn();
    return { status: 'LIVE', endpoint, data };
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      const httpStatus = error.response?.status;
      if (httpStatus === 404 || httpStatus === 501) {
        return {
          status: 'MISSING_API',
          endpoint,
          httpStatus,
          message: `Backend endpoint ${endpoint} is not implemented yet (HTTP ${httpStatus}). Coordinate with Developer 2 / Developer 3.`,
        };
      }
      if (httpStatus === 401) {
        return {
          status: 'UNAUTHORIZED',
          endpoint,
          httpStatus,
          message: 'Your Admin session is missing or expired. Please sign in again.',
        };
      }
      if (httpStatus === 403) {
        return {
          status: 'ERROR',
          endpoint,
          httpStatus,
          message: parseAdminApiError(error).message,
        };
      }
    }

    return {
      status: 'ERROR',
      endpoint,
      message: parseAdminApiError(error, `Request to ${endpoint} failed.`).message,
    };
  }
}

export async function fetchAdminOverview(): Promise<
  AdminApiResult<AdminOverviewData>
> {
  const res = await executeAdminRequest('/api/admin/overview', async () => {
    const r = await api.get<{ data: AdminOverviewData }>('/admin/overview');
    return r.data.data;
  });

  if (res.status === 'MISSING_API') {
    // Supplement with real public GET /api/needs count when /api/admin/overview is not yet implemented
    try {
      const needsRes = await api.get<{ data: { needs: AdminNeedRow[] } }>('/needs');
      const liveNeedsCount = needsRes.data?.data?.needs?.length ?? 0;
      return {
        ...res,
        data: {
          registeredUsers: null,
          verifiedInstitutions: null,
          pendingInstitutionVerifications: null,
          pendingRestaurantVerifications: null,
          activeFieldOfficers: null,
          pendingInspections: null,
          publishedNeeds: liveNeedsCount,
          totalDonations: null,
          activeFoodOffers: null,
          recentActivities: [],
        },
        sourceNote:
          'Published Needs count is live from GET /api/needs; remaining overview metrics await GET /api/admin/overview.',
      };
    } catch {
      return res;
    }
  }

  return res;
}

export async function fetchInstitutions(): Promise<
  AdminApiResult<InstitutionApplication[]>
> {
  return executeAdminRequest('/api/admin/institutions', async () => {
    const r = await api.get<{ data: { institutions: InstitutionApplication[] } }>(
      '/admin/institutions'
    );
    return r.data.data.institutions;
  });
}

export async function assignInstitutionOfficer(
  institutionId: string,
  payload: { officerId: string; scheduledVisitAt: string }
): Promise<AdminApiResult<InstitutionApplication>> {
  return executeAdminRequest(
    `/api/admin/institutions/${institutionId}/assign-officer`,
    async () => {
      const r = await api.post<{ data: { institution: InstitutionApplication } }>(
        `/admin/institutions/${institutionId}/assign-officer`,
        payload
      );
      return r.data.data.institution;
    }
  );
}

export async function reassignInspectionAssignment(
  assignmentId: string,
  payload: { officerId: string; scheduledAt: string }
): Promise<AdminApiResult<{ id: string; status: string; officerName: string; scheduledAt: string }>> {
  return executeAdminRequest(
    `/api/admin/inspections/${assignmentId}/reassign`,
    async () => {
      const r = await api.patch<{
        data: { inspection: { id: string; status: string; officerName: string; scheduledAt: string } };
      }>(`/admin/inspections/${assignmentId}/reassign`, payload);
      return r.data.data.inspection;
    }
  );
}

export async function fetchInstitutionInspectionReport(
  institutionId: string
): Promise<AdminApiResult<InspectionReportSummary | null>> {
  return executeAdminRequest(
    `/api/admin/institutions/${institutionId}/inspection-report`,
    async () => {
      const r = await api.get<{ data: { report: InspectionReportSummary | null } }>(
        `/admin/institutions/${institutionId}/inspection-report`
      );
      return r.data.data.report ?? null;
    }
  );
}

export async function submitInstitutionDecision(
  institutionId: string,
  payload: {
    decision: Extract<
      InstitutionVerificationStatus,
      'APPROVED' | 'REJECTED' | 'CORRECTIONS_REQUIRED'
    > | 'REINSPECTION_REQUESTED';
    remarks: string;
  }
): Promise<AdminApiResult<InstitutionApplication>> {
  return executeAdminRequest(
    `/api/admin/institutions/${institutionId}/decision`,
    async () => {
      const r = await api.patch<{ data: { institution: InstitutionApplication } }>(
        `/admin/institutions/${institutionId}/decision`,
        payload
      );
      return r.data.data.institution;
    }
  );
}

export async function fetchPrivateDocumentBlob(
  endpoint: string
): Promise<AdminApiResult<{ objectUrl: string; mimeType: string }>> {
  try {
    const relative = endpoint.replace(/^\/api/, '');
    const r = await api.get<Blob>(relative, { responseType: 'blob' });
    const rawHeader: unknown = r.headers['content-type'];
    const mimeType =
      typeof rawHeader === 'string' ? rawHeader : 'application/octet-stream';
    const objectUrl = URL.createObjectURL(r.data);
    return { status: 'LIVE', endpoint, data: { objectUrl, mimeType } };
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      const httpStatus = error.response?.status;
      let parsedMsg: string | undefined;
      if (error.response?.data instanceof Blob) {
        try {
          const text = await error.response.data.text();
          const json = JSON.parse(text) as { message?: string };
          if (typeof json.message === 'string' && json.message.trim()) {
            parsedMsg = json.message;
          }
        } catch {
          // Ignore non-JSON blob error body
        }
      }
      if (httpStatus === 401) {
        return {
          status: 'UNAUTHORIZED',
          endpoint,
          httpStatus,
          message:
            parsedMsg || 'Your Admin session is missing or expired. Please sign in again.',
        };
      }
      return {
        status: httpStatus === 501 ? 'MISSING_API' : 'ERROR',
        endpoint,
        httpStatus,
        message: parsedMsg || parseAdminApiError(error, 'Unable to retrieve private document.').message,
      };
    }

    return {
      status: 'ERROR',
      endpoint,
      message: parseAdminApiError(error, 'Unable to retrieve private document.').message,
    };
  }
}

export async function fetchRestaurants(): Promise<
  AdminApiResult<RestaurantApplication[]>
> {
  return executeAdminRequest('/api/admin/restaurants', async () => {
    const r = await api.get<{ data: { restaurants: RestaurantApplication[] } }>(
      '/admin/restaurants'
    );
    return r.data.data.restaurants;
  });
}

export async function submitRestaurantDecision(
  restaurantId: string,
  payload: {
    decision: Extract<
      RestaurantApplicationStatus,
      'APPROVED' | 'REJECTED' | 'CORRECTIONS_REQUIRED'
    >;
    remarks: string;
  }
): Promise<AdminApiResult<RestaurantApplication>> {
  return executeAdminRequest(
    `/api/admin/restaurants/${restaurantId}/decision`,
    async () => {
      const r = await api.patch<{ data: { restaurant: RestaurantApplication } }>(
        `/admin/restaurants/${restaurantId}/decision`,
        payload
      );
      return r.data.data.restaurant;
    }
  );
}

export async function fetchFieldOfficers(): Promise<
  AdminApiResult<FieldOfficerProfile[]>
> {
  return executeAdminRequest('/api/admin/field-officers', async () => {
    const r = await api.get<{ data: { officers: FieldOfficerProfile[] } }>(
      '/admin/field-officers'
    );
    return r.data.data.officers;
  });
}

export async function createFieldOfficerAccount(payload: {
  name: string;
  email: string;
  phone: string;
  password: string;
  assignedRegion: string;
}): Promise<AdminApiResult<FieldOfficerProfile>> {
  return executeAdminRequest('/api/admin/field-officers', async () => {
    const r = await api.post<{ data: { officer: FieldOfficerProfile } }>(
      '/admin/field-officers',
      payload
    );
    return r.data.data.officer;
  });
}

export async function fetchInspections(): Promise<
  AdminApiResult<InspectionAssignment[]>
> {
  return executeAdminRequest('/api/admin/inspections', async () => {
    const r = await api.get<{ data: { inspections: InspectionAssignment[] } }>(
      '/admin/inspections'
    );
    return r.data.data.inspections;
  });
}

export async function reassignInspectionOfficer(
  inspectionId: string,
  payload: { officerId: string; scheduledAt: string }
): Promise<AdminApiResult<InspectionAssignment>> {
  return executeAdminRequest(
    `/api/admin/inspections/${inspectionId}/reassign`,
    async () => {
      const r = await api.patch<{ data: { inspection: InspectionAssignment } }>(
        `/admin/inspections/${inspectionId}/reassign`,
        payload
      );
      return r.data.data.inspection;
    }
  );
}

export async function fetchPlatformUsers(params?: {
  role?: UserRole | 'ALL';
  search?: string;
}): Promise<AdminApiResult<PlatformUserRow[]>> {
  return executeAdminRequest('/api/admin/users', async () => {
    const r = await api.get<{ data: { users: PlatformUserRow[] } }>(
      '/admin/users',
      {
        params: {
          ...(params?.role && params.role !== 'ALL' ? { role: params.role } : {}),
          ...(params?.search ? { search: params.search } : {}),
        },
      }
    );
    return r.data.data.users;
  });
}

export async function toggleUserAccountStatus(
  userId: string,
  isActive: boolean
): Promise<AdminApiResult<PlatformUserRow>> {
  return executeAdminRequest(`/api/admin/users/${userId}/status`, async () => {
    const r = await api.patch<{ data: { user: PlatformUserRow } }>(
      `/admin/users/${userId}/status`,
      { isActive }
    );
    return r.data.data.user;
  });
}

export async function fetchAdminNeeds(): Promise<
  AdminApiResult<AdminNeedRow[]>
> {
  const adminRes = await executeAdminRequest('/api/admin/needs', async () => {
    const r = await api.get<{ data: { needs: AdminNeedRow[] } }>('/admin/needs');
    return r.data.data.needs;
  });

  if (adminRes.status === 'MISSING_API') {
    const publicRes = await executeAdminRequest('/api/needs', async () => {
      const r = await api.get<{ data: { needs: AdminNeedRow[] } }>('/needs');
      return r.data.data.needs;
    });
    if (publicRes.status === 'LIVE') {
      return {
        ...publicRes,
        sourceNote:
          'Showing live OPEN needs from GET /api/needs. Pending/expired institutional needs require GET /api/admin/needs.',
      };
    }
  }

  return adminRes;
}

export async function fetchAdminDonations(): Promise<
  AdminApiResult<AdminDonationRow[]>
> {
  return executeAdminRequest('/api/admin/donations', async () => {
    const r = await api.get<{ data: { donations: AdminDonationRow[] } }>(
      '/admin/donations'
    );
    return r.data.data.donations;
  });
}

export async function fetchAdminFoodOffers(): Promise<
  AdminApiResult<AdminFoodOfferRow[]>
> {
  return executeAdminRequest('/api/admin/food-offers', async () => {
    const r = await api.get<{ data: { foodOffers: AdminFoodOfferRow[] } }>(
      '/admin/food-offers'
    );
    return r.data.data.foodOffers;
  });
}

export async function fetchAdminComplaints(): Promise<
  AdminApiResult<AdminComplaintRow[]>
> {
  return executeAdminRequest('/api/admin/complaints', async () => {
    const r = await api.get<{ data: { complaints: AdminComplaintRow[] } }>(
      '/admin/complaints'
    );
    return r.data.data.complaints;
  });
}

export async function fetchAdminReports(): Promise<
  AdminApiResult<AdminReportsData>
> {
  return executeAdminRequest('/api/admin/reports', async () => {
    const r = await api.get<{ data: AdminReportsData }>('/admin/reports');
    return r.data.data;
  });
}

export type AdminSupportTicketStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED';

export interface AdminSupportTicket {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  category: string;
  subject: string;
  message: string;
  status: AdminSupportTicketStatus;
  adminNotes?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function fetchAdminSupportTickets(): Promise<
  AdminApiResult<AdminSupportTicket[]>
> {
  return executeAdminRequest('/api/support/admin/tickets', async () => {
    const r = await api.get<{ data: { tickets: AdminSupportTicket[] } }>(
      '/support/admin/tickets'
    );
    return r.data.data.tickets ?? [];
  });
}

export async function updateAdminSupportTicket(
  ticketId: string,
  payload: { status: AdminSupportTicketStatus; adminNotes?: string }
): Promise<AdminApiResult<AdminSupportTicket>> {
  return executeAdminRequest(`/api/support/admin/tickets/${ticketId}`, async () => {
    const r = await api.patch<{ data: { ticket: AdminSupportTicket } }>(
      `/support/admin/tickets/${ticketId}`,
      payload
    );
    return r.data.data.ticket;
  });
}
