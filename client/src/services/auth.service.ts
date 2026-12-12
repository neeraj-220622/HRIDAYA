import axios from 'axios';
import api from './api';
import type {
  ApiErrorPayload,
  AuthApiResponse,
  AuthSuccessData,
  AuthUser,
  CurrentUserApiResponse,
  GoogleAuthRequest,
  GoogleAuthResponseData,
  LoginRequest,
  RegisterApiResponse,
  RegisterRequest,
  RestaurantApplicationSummary,
} from '../types/auth';

export interface AuthServiceError {
  message: string;
  status?: number;
  code?: string;
}

export interface RegisterResult {
  user: AuthUser;
  message: string;
  requiresEmailVerification: boolean;
}

function isAuthUser(value: unknown): value is AuthUser {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.email === 'string' &&
    typeof candidate.role === 'string'
  );
}

function isAuthSuccessData(value: unknown): value is AuthSuccessData {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    isAuthUser(candidate.user) &&
    typeof candidate.token === 'string' &&
    candidate.token.length > 0
  );
}

export function setApiAuthToken(token: string | null): void {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

export function parseAuthServiceError(
  error: unknown,
  fallbackMessage = 'Unable to complete authentication request.'
): AuthServiceError {
  if (!axios.isAxiosError(error)) {
    if (error instanceof Error && error.message) {
      return { message: error.message };
    }
    return { message: fallbackMessage };
  }

  if (!error.response) {
    return {
      message:
        'Unable to reach HRIDAYA authentication server. Please verify the backend is running.',
    };
  }

  const { status, data } = error.response;
  const payload = (
    typeof data === 'object' && data !== null ? data : {}
  ) as ApiErrorPayload;
  const detailText =
    Array.isArray(payload.errors) && payload.errors.length > 0
      ? payload.errors
          .map((item) => item.message)
          .filter(Boolean)
          .join(' ')
      : '';

  if (status === 400) {
    return {
      status,
      code: payload.code,
      message:
        detailText ||
        payload.message ||
        'Please check the submitted details and try again.',
    };
  }

  if (status === 401) {
    return {
      status,
      code: payload.code,
      message:
        payload.message ||
        'Invalid email or password, or your session has expired.',
    };
  }

  if (status === 403) {
    return {
      status,
      code: payload.code,
      message:
        payload.message || 'You do not have permission to perform this action.',
    };
  }

  if (status === 404) {
    return {
      status,
      code: payload.code,
      message:
        payload.message ||
        'Authentication endpoint is not available on the backend yet (HTTP 404).',
    };
  }

  if (status === 409) {
    return {
      status,
      code: payload.code,
      message: payload.message || 'This email address is already registered.',
    };
  }

  if (status === 429) {
    return {
      status,
      code: payload.code,
      message:
        payload.message ||
        'Too many attempts. Please wait a moment before trying again.',
    };
  }

  if (status >= 500) {
    return {
      status,
      code: payload.code,
      message:
        payload.message ||
        'Server error while processing authentication. Please try again shortly.',
    };
  }

  return {
    status,
    code: payload.code,
    message: detailText || payload.message || fallbackMessage,
  };
}

export async function loginUser(payload: LoginRequest): Promise<AuthSuccessData> {
  const response = await api.post<AuthApiResponse>('/auth/login', payload);
  const body = response.data;

  if (!body?.success || !isAuthSuccessData(body.data)) {
    throw new Error(
      body?.message || 'Unexpected login response from HRIDAYA API.'
    );
  }

  return body.data;
}

export async function googleAuth(
  payload: GoogleAuthRequest
): Promise<GoogleAuthResponseData> {
  const response = await api.post<{
    success?: boolean;
    message?: string;
    data?: GoogleAuthResponseData;
  }>('/auth/google', payload);
  const body = response.data;
  const candidate = body?.data;

  if (!body?.success || !candidate || !isAuthUser(candidate.user)) {
    throw new Error(
      body?.message || 'Unexpected Google authentication response from HRIDAYA API.'
    );
  }

  const requiresEmailVerification = Boolean(candidate.requiresEmailVerification);
  if (
    !requiresEmailVerification &&
    (typeof candidate.token !== 'string' || candidate.token.length === 0)
  ) {
    throw new Error(
      body?.message || 'Unexpected Google authentication response from HRIDAYA API.'
    );
  }

  return {
    user: candidate.user,
    token: candidate.token,
    requiresEmailVerification,
    verificationToken: candidate.verificationToken,
  };
}

export async function registerUser(
  payload: RegisterRequest
): Promise<RegisterResult> {
  const response = await api.post<RegisterApiResponse>('/auth/register', payload);
  const body = response.data;

  if (!body?.success || !body.data || !isAuthUser(body.data.user)) {
    throw new Error(
      body?.message || 'Unexpected registration response from HRIDAYA API.'
    );
  }

  return {
    user: body.data.user,
    message: body.message || 'Registration successful',
    requiresEmailVerification: Boolean(body.data.requiresEmailVerification),
  };
}

export async function verifyEmailOtpOrToken(payload: {
  email?: string;
  otp?: string;
  token?: string;
  verificationToken?: string;
}): Promise<{ user: AuthUser; token?: string; message: string }> {
  const response = await api.post<{
    success: boolean;
    message: string;
    data?: { user: AuthUser; token?: string };
  }>('/auth/verify-email', payload);

  const body = response.data;
  if (!body?.success || !body.data || !isAuthUser(body.data.user)) {
    throw new Error(body?.message || 'Unable to verify email address.');
  }

  return {
    user: body.data.user,
    token: body.data.token,
    message: body.message || 'Email verified successfully. You can now sign in.',
  };
}

export async function resendVerificationEmailApi(email: string): Promise<{
  email: string;
  cooldownSeconds: number;
  message: string;
}> {
  const response = await api.post<{
    success: boolean;
    message: string;
    data?: { email: string; cooldownSeconds: number };
  }>('/auth/resend-verification', { email });

  const body = response.data;
  if (!body?.success || !body.data) {
    throw new Error(body?.message || 'Unable to resend verification email.');
  }

  return {
    email: body.data.email,
    cooldownSeconds: body.data.cooldownSeconds ?? 60,
    message: body.message || 'A new verification code has been sent.',
  };
}

export async function registerTraditionalRestaurant(formData: FormData): Promise<{
  user: AuthUser;
  restaurant: RestaurantApplicationSummary;
  message: string;
}> {
  const response = await api.post<{
    success: boolean;
    message: string;
    data?: {
      user: AuthUser;
      restaurant: RestaurantApplicationSummary;
    };
  }>('/auth/register/restaurant', formData, {
    headers: {
      'Content-Type': undefined,
    },
  });

  const body = response.data;
  if (
    !body?.success ||
    !body.data ||
    !isAuthUser(body.data.user) ||
    !body.data.restaurant
  ) {
    throw new Error(
      body?.message || 'Unexpected restaurant registration response from HRIDAYA API.'
    );
  }

  return {
    user: body.data.user,
    restaurant: body.data.restaurant,
    message: body.message || 'Restaurant registration submitted successfully',
  };
}

export async function submitGoogleRestaurantOnboarding(
  formData: FormData
): Promise<RestaurantApplicationSummary> {
  const response = await api.post<{
    success: boolean;
    message: string;
    data?: { restaurant: RestaurantApplicationSummary };
  }>('/restaurants/onboarding', formData, {
    headers: {
      'Content-Type': undefined,
    },
  });

  const body = response.data;
  if (!body?.success || !body.data?.restaurant) {
    throw new Error(
      body?.message || 'Unexpected restaurant onboarding response from HRIDAYA API.'
    );
  }

  return body.data.restaurant;
}

export async function getMyRestaurantApplication(): Promise<RestaurantApplicationSummary | null> {
  const response = await api.get<{
    success: boolean;
    message: string;
    data?: { restaurant: RestaurantApplicationSummary | null };
  }>('/restaurants/me');

  const body = response.data;
  if (!body?.success || !body.data) {
    throw new Error(body?.message || 'Unable to fetch restaurant application.');
  }

  return body.data.restaurant ?? null;
}

export async function reuploadRestaurantDocument(
  documentId: string,
  file: File
): Promise<RestaurantApplicationSummary> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<{
    success: boolean;
    message: string;
    data?: { restaurant: RestaurantApplicationSummary };
  }>(`/restaurants/me/documents/${encodeURIComponent(documentId)}/reupload`, formData, {
    headers: {
      'Content-Type': undefined,
    },
  });

  const body = response.data;
  if (!body?.success || !body.data?.restaurant) {
    throw new Error(body?.message || 'Unable to re-upload restaurant document.');
  }

  return body.data.restaurant;
}

export async function fetchMyRestaurantDocumentBlob(
  documentId: string
): Promise<Blob> {
  const response = await api.get<Blob>(
    `/restaurants/me/documents/${encodeURIComponent(documentId)}`,
    { responseType: 'blob' }
  );
  return response.data;
}

export async function getCurrentUser(token: string): Promise<AuthUser> {
  const response = await api.get<CurrentUserApiResponse>('/auth/me', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const body = response.data;
  if (!body?.success || !body.data) {
    throw new Error(body?.message || 'Unable to verify current user session.');
  }

  const candidateUser =
    typeof body.data === 'object' && 'user' in body.data
      ? body.data.user
      : body.data;

  if (!isAuthUser(candidateUser)) {
    throw new Error('Invalid user profile returned by /api/auth/me.');
  }

  return candidateUser;
}
