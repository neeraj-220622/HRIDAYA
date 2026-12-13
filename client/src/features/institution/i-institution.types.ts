export const INSTITUTION_TYPE_OPTIONS = [
  {
    value: 'ORPHANAGE',
    label: 'Orphanage',
    summary: 'Residential care, nutrition, education, and daily essentials for children.',
  },
  {
    value: 'OLD_AGE_HOME',
    label: 'Old-Age Home',
    summary: 'Assisted living, healthcare, meals, and dignity support for senior residents.',
  },
] as const;

export type InstitutionType = (typeof INSTITUTION_TYPE_OPTIONS)[number]['value'];

export type VisitStatus =
  | 'NOT_SCHEDULED'
  | 'SCHEDULED'
  | 'RESCHEDULED'
  | 'COMPLETED'
  | 'CANCELLED';

export type InspectionRecommendation = 'APPROVE' | 'REJECT' | 'REINSPECT';

export interface VerificationTracking {
  assignedOfficerId?: string | null;
  assignedOfficerName: string | null;
  assignedAt: string | null;
  visitStatus: VisitStatus;
  appointmentDate: string | null;
  appointmentTime: string | null;
  visitAcknowledgedAt?: string | null;
  visitRescheduleRequested?: boolean;
  visitRescheduleRequestedAt?: string | null;
  visitReschedulePreferredDate?: string | null;
  visitReschedulePreferredTime?: string | null;
  visitRescheduleReason?: string | null;
  visitCompletedAt: string | null;
  authorizedVisitNotes: string | null;
  inspectionRecommendation?: InspectionRecommendation | null;
  inspectionFindings?: string | null;
  inspectionReportSubmitted: boolean;
  inspectionReportSubmittedAt: string | null;
  decidedAt: string | null;
}

export type VerificationStatus =
  | 'NOT_SUBMITTED'
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED';

export const INSTITUTION_DOCUMENT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

export type AllowedDocumentMimeType =
  (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number];

export const REQUIRED_DOCUMENT_CATEGORIES = [
  'REGISTRATION_CERTIFICATE',
  'ADDRESS_PROOF',
  'REPRESENTATIVE_AUTHORIZATION',
] as const;

export type RequiredDocumentCategory =
  (typeof REQUIRED_DOCUMENT_CATEGORIES)[number];

export type InstitutionDocumentCategory =
  | RequiredDocumentCategory
  | 'SUPPORTING';

export const DOCUMENT_CATEGORY_LABELS: Record<
  InstitutionDocumentCategory,
  { title: string; helper: string; required: boolean }
> = {
  REGISTRATION_CERTIFICATE: {
    title: 'Government Registration / Recognition Certificate',
    helper: 'Official NGO, trust, society, or government care-home registration certificate.',
    required: true,
  },
  ADDRESS_PROOF: {
    title: 'Institution Address Proof',
    helper: 'Recent utility bill, lease/property document, or municipal notice showing premise address.',
    required: true,
  },
  REPRESENTATIVE_AUTHORIZATION: {
    title: 'Representative Authorization Proof',
    helper: 'Board resolution, authorization letter, or trustee ID confirming signing authority.',
    required: true,
  },
  SUPPORTING: {
    title: 'Additional Supporting Documents (Optional)',
    helper: 'Optional fire safety, food safety, or care recognition records (PDF, JPG, PNG).',
    required: false,
  },
};

export interface UploadedDocumentRecord {
  id: string;
  category: InstitutionDocumentCategory;
  originalFileName: string;
  mimeType: AllowedDocumentMimeType;
  sizeBytes: number;
  uploadedAt: string;
  contentPath: string;
  fileAvailable?: boolean;
}

export interface InstitutionAddressInput {
  street: string;
  district: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface InstitutionOnboardingPayload {
  name: string;
  institutionType: InstitutionType;
  registrationNumber: string;
  contactEmail: string;
  contactPhone: string;
  description?: string;
  residentCapacity: number;
  address: InstitutionAddressInput;
  representativeDesignation: string;
  representativeContactPhone: string;
  documentIds: string[];
  declarationAccepted: true;
}

export interface InstitutionApplication {
  id: string;
  name: string;
  institutionType: InstitutionType;
  registrationNumber: string | null;
  description: string;
  contactEmail: string;
  contactPhone: string;
  residentCapacity: number | null;
  address: InstitutionAddressInput;
  representative: {
    userId: string;
    fullName: string;
    designation: string;
    email: string;
    contactPhone: string;
  };
  documents: UploadedDocumentRecord[];
  declarationAccepted: boolean;
  verificationStatus: VerificationStatus;
  verificationTracking: VerificationTracking;
  rejectionReason: string | null;
  submittedAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionApiResponse {
  success: boolean;
  message: string;
  code?: string;
  data?: {
    institution: InstitutionApplication | null;
  };
}

export interface InstitutionDocumentUploadResponse {
  success: boolean;
  message: string;
  code?: string;
  data?: {
    document: UploadedDocumentRecord;
  };
}

export interface DashboardNeedSummary {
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

export interface DashboardContributionSummary {
  id: string;
  needTitle: string;
  donorName: string;
  contributionType?: string;
  quantity: number;
  unit: string;
  status: string;
  createdAt: string;
}

export interface DashboardOccasionRequest {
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

export interface InstitutionDashboardData {
  institution: InstitutionApplication;
  stats: {
    activeRequests: number;
    incomingContributions: number;
    fulfilledRequests: number;
  };
  recentRequests: DashboardNeedSummary[];
  recentContributions: DashboardContributionSummary[];
  occasionRequests: DashboardOccasionRequest[];
}

export interface InstitutionDashboardApiResponse {
  success: boolean;
  message: string;
  code?: string;
  data?: InstitutionDashboardData;
}

export type InstitutionOnboardingStep = 1 | 2 | 3 | 4;

export interface OnboardingFormState {
  name: string;
  institutionType: InstitutionType;
  registrationNumber: string;
  contactEmail: string;
  contactPhone: string;
  description: string;
  residentCapacity: string;
  street: string;
  district: string;
  state: string;
  postalCode: string;
  country: string;
  representativeDesignation: string;
  representativeContactPhone: string;
  declarationAccepted: boolean;
}

export type OnboardingFieldErrors = Partial<Record<keyof OnboardingFormState, string>>;
