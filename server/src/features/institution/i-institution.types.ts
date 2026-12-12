import type {
  InspectionRecommendation,
  InstitutionDocumentCategory,
  InstitutionType,
  VerificationStatus,
  VisitStatus,
} from '../../models/institution.model';
import type { AllowedDocumentMimeType } from './i-institution-document.model';

export interface InstitutionOnboardingAddressInput {
  street: string;
  district: string;
  state: string;
  postalCode: string;
  country?: string;
}

export interface CreateInstitutionApplicationInput {
  name: string;
  institutionType: InstitutionType;
  registrationNumber: string;
  contactEmail: string;
  contactPhone: string;
  description?: string;
  residentCapacity: number;
  address: InstitutionOnboardingAddressInput;
  location?: SafeInstitutionLocationDto;
  representativeDesignation: string;
  representativeContactPhone?: string;
  documentIds: string[];
  declarationAccepted: true;
}

export interface SafeInstitutionDocumentDto {
  id: string;
  category: InstitutionDocumentCategory;
  originalFileName: string;
  mimeType: AllowedDocumentMimeType;
  sizeBytes: number;
  uploadedAt: string;
  contentPath: string;
  fileAvailable?: boolean;
}

export interface SafeInstitutionAddressDto {
  street: string;
  district: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface SafeInstitutionRepresentativeDto {
  userId: string;
  fullName: string;
  designation: string;
  email: string;
  contactPhone: string;
}

export interface SafeVerificationTrackingDto {
  assignedOfficerId: string | null;
  assignedOfficerName: string | null;
  assignedAt: string | null;
  visitStatus: VisitStatus;
  appointmentDate: string | null;
  appointmentTime: string | null;
  visitAcknowledgedAt: string | null;
  visitRescheduleRequested: boolean;
  visitRescheduleRequestedAt: string | null;
  visitReschedulePreferredDate: string | null;
  visitReschedulePreferredTime: string | null;
  visitRescheduleReason: string | null;
  visitCompletedAt: string | null;
  authorizedVisitNotes: string | null;
  inspectionRecommendation: InspectionRecommendation | null;
  inspectionFindings: string | null;
  inspectionReportSubmitted: boolean;
  inspectionReportSubmittedAt: string | null;
  decidedAt: string | null;
}

export interface SafeInstitutionLocationDto {
  area?: string;
  latitude?: number;
  longitude?: number;
}

export interface SafeInstitutionApplicationDto {
  id: string;
  name: string;
  institutionType: InstitutionType;
  registrationNumber: string | null;
  description: string;
  contactEmail: string;
  contactPhone: string;
  residentCapacity: number | null;
  address: SafeInstitutionAddressDto;
  location?: SafeInstitutionLocationDto;
  representative: SafeInstitutionRepresentativeDto;
  documents: SafeInstitutionDocumentDto[];
  declarationAccepted: boolean;
  verificationStatus: VerificationStatus;
  verificationTracking: SafeVerificationTrackingDto;
  rejectionReason: string | null;
  submittedAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardNeedSummaryDto {
  id: string;
  title: string;
  category: string;
  quantityRequired: number;
  remainingQuantity: number;
  unit: string;
  urgency: string;
  status: string;
  createdAt: string;
}

export interface DashboardContributionSummaryDto {
  id: string;
  needTitle: string;
  donorName: string;
  contributionType?: string;
  quantity: number;
  unit: string;
  status: string;
  createdAt: string;
}

export interface DashboardOccasionRequestDto {
  id: string;
  donorId: string;
  donorName: string;
  title: string;
  occasionCategory: string;
  occasionDate: string;
  description: string;
  contributionTypes: string[];
  proposedActivities: string[];
  itinerary: Array<{ id: string; time: string; activity: string }>;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  submittedAtLabel: string;
  institutionRemarks?: string;
}

export interface InstitutionDashboardSummaryDto {
  institution: SafeInstitutionApplicationDto;
  stats: {
    activeRequests: number;
    incomingContributions: number;
    fulfilledRequests: number;
  };
  recentRequests: DashboardNeedSummaryDto[];
  recentContributions: DashboardContributionSummaryDto[];
  occasionRequests: DashboardOccasionRequestDto[];
}
