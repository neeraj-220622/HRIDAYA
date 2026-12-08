export type UserRole =
  | 'DONOR'
  | 'INSTITUTION_REPRESENTATIVE'
  | 'RESTAURANT_REPRESENTATIVE'
  | 'COMMUNITY_REPRESENTATIVE'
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
  role: UserRole;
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
  message?: string;
  errors?: ApiFieldError[];
}
