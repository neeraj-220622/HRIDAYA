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

export type VerificationStatus =
  | 'NOT_SUBMITTED'
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED';

export interface InstitutionAddressInput {
  street: string;
  district: string;
  state: string;
  postalCode: string;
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
  address: InstitutionAddressInput & { country: string };
  representative: {
    userId: string;
    fullName: string;
    designation: string;
    email: string;
    contactPhone: string;
  };
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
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
