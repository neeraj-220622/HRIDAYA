import type {
  InstitutionDocumentCategory,
  InstitutionType,
  VerificationStatus,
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
  representative: SafeInstitutionRepresentativeDto;
  documents: SafeInstitutionDocumentDto[];
  declarationAccepted: boolean;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
