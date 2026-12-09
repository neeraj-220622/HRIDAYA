export type PublicUserRole =
  | 'DONOR'
  | 'COMMUNITY_REPRESENTATIVE'
  | 'RESTAURANT_REPRESENTATIVE'
  | 'INSTITUTION_REPRESENTATIVE';

export type UserRole =
  | PublicUserRole
  | 'ADMIN'
  | 'VERIFICATION_OFFICER';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: PublicUserRole;
}

export interface GoogleAuthRequest {
  credential: string;
  phone?: string;
  role?: PublicUserRole;
}

export interface AuthSuccessData {
  user: AuthUser;
  token: string;
}

export interface AuthApiResponse {
  success: boolean;
  message: string;
  data?: AuthSuccessData;
}

export interface RegisterSuccessData {
  user: AuthUser;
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
