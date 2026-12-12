export type SignupRole =
  | 'DONOR'
  | 'RESTAURANT_REPRESENTATIVE'
  | 'INSTITUTION_REPRESENTATIVE';

export type PublicUserRole = SignupRole | 'COMMUNITY_REPRESENTATIVE';

export const SIGNUP_ROLE_OPTIONS: ReadonlyArray<{
  value: SignupRole;
  label: string;
}> = [
  { value: 'DONOR', label: 'Individual Donor' },
  { value: 'RESTAURANT_REPRESENTATIVE', label: 'Restaurant' },
  { value: 'INSTITUTION_REPRESENTATIVE', label: 'Institution' },
];

export type UserRole =
  | PublicUserRole
  | 'ADMIN'
  | 'VERIFICATION_OFFICER';

export type RestaurantApplicationStatus =
  | 'SUBMITTED'
  | 'PENDING_REVIEW'
  | 'UNDER_REVIEW'
  | 'CORRECTION_REQUIRED'
  | 'APPROVED'
  | 'REJECTED';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified?: boolean;
  restaurantApplicationStatus?: RestaurantApplicationStatus | null;
}

export interface PendingRestaurantSignupAccount {
  name: string;
  email: string;
  phone?: string;
  password: string;
}

export interface RestaurantApplicationDocumentSummary {
  documentId: string;
  category: 'FSSAI_CERTIFICATE' | 'OWNER_IDENTITY_PROOF';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  fileAvailable: boolean;
}

export interface RestaurantApplicationSummary {
  id: string;
  userId: string;
  restaurantName: string;
  legalBusinessName?: string;
  businessType: string;
  ownerName?: string;
  ownerFullName?: string;
  mobileNumber?: string;
  doorNumber?: string;
  street?: string;
  city: string;
  district?: string;
  state: string;
  pinCode: string;
  yearEstablished?: number;
  numberOfOutlets?: number;
  description?: string;
  fssaiNumber: string;
  fssaiCategory: string;
  applicationStatus: RestaurantApplicationStatus;
  submittedAt: string;
  rejectionReason?: string;
  correctionMessage?: string;
  documents?: RestaurantApplicationDocumentSummary[];
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  phone?: string;
  password: string;
  role: SignupRole;
}

export interface GoogleAuthRequest {
  credential: string;
  phone?: string;
  role?: SignupRole;
}

export interface AuthSuccessData {
  user: AuthUser;
  token: string;
}

export interface GoogleAuthResponseData {
  user: AuthUser;
  token?: string;
  requiresEmailVerification?: boolean;
  verificationToken?: string;
}

export interface AuthApiResponse {
  success: boolean;
  message: string;
  data?: AuthSuccessData | GoogleAuthResponseData;
}

export interface RegisterSuccessData {
  user: AuthUser;
  requiresEmailVerification?: boolean;
}

export interface RegisterApiResponse {
  success: boolean;
  message: string;
  data?: RegisterSuccessData;
}

export interface CurrentUserApiResponse {
  success: boolean;
  message?: string;
  data?: { user?: AuthUser } | AuthUser;
}

export interface ApiFieldError {
  field?: string;
  message: string;
}

export interface ApiErrorPayload {
  success?: boolean;
  code?: string;
  message?: string;
  errors?: ApiFieldError[];
}
