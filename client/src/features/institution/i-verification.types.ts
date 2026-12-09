import type {
  InspectionRecommendation,
  InstitutionApplication,
  VerificationStatus,
} from './i-institution.types';

export interface VerificationOfficerSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export interface ReviewerVerificationApplication extends InstitutionApplication {
  internalReviewerNotes: string | null;
}

export interface OfficersApiResponse {
  success: boolean;
  message: string;
  data?: {
    officers: VerificationOfficerSummary[];
  };
}

export interface VerificationApplicationsApiResponse {
  success: boolean;
  message: string;
  data?: {
    applications: ReviewerVerificationApplication[];
  };
}

export interface VerificationApplicationDetailApiResponse {
  success: boolean;
  message: string;
  data?: {
    application: ReviewerVerificationApplication;
  };
}

export interface AssignOfficerPayload {
  institutionId: string;
  officerId: string;
}

export interface ScheduleVisitPayload {
  appointmentDate: string;
  appointmentTime: string;
  authorizedVisitNotes?: string;
}

export interface SubmitInspectionPayload {
  institutionId: string;
  visitCompletedAt?: string;
  authorizedVisitNotes: string;
  inspectionFindings: string;
  inspectionRecommendation: InspectionRecommendation;
  internalReviewerNotes?: string;
}

export interface AdminDecisionPayload {
  decision: 'APPROVED' | 'REJECTED' | 'REINSPECT';
  rejectionReason?: string;
  internalReviewerNotes?: string;
}

export type AdminStatusFilter = VerificationStatus | 'ALL';
