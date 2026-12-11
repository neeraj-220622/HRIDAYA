import axios from 'axios';
import type { AdminUser, SystemHealth } from '../types/admin';
import api, { setAdminApiToken } from './api';

interface ApiErrorPayload {
  success?: boolean;
  message?: string;
  code?: string;
  errors?: Array<{ field?: string; message?: string }>;
}

function isAdminUserShape(value: unknown): value is AdminUser {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    typeof obj.email === 'string' &&
    typeof obj.role === 'string'
  );
}

export function parseAdminApiError(
  error: unknown,
  fallback = 'Unable to complete request.'
): { message: string; status?: number; code?: string } {
  if (!axios.isAxiosError(error)) {
    return {
      message: error instanceof Error && error.message ? error.message : fallback,
    };
  }

  if (!error.response) {
    if (
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT' ||
      error.message.toLowerCase().includes('timeout')
    ) {
      return {
        code: error.code,
        message:
          'Request timed out while waiting for the HRIDAYA backend server. Please try again.',
      };
    }

    if (error.code === 'ERR_CANCELED') {
      return {
        code: error.code,
        message: 'The authentication request was canceled before completion.',
      };
    }

    const reason = [error.code, error.message].filter(Boolean).join(': ');
    return {
      code: error.code,
      message: reason
        ? `Unable to reach the HRIDAYA backend server (${reason}). Verify the Express API is running.`
        : 'Unable to reach the HRIDAYA backend server. Verify the Express API is running.',
    };
  }

  const { status, data } = error.response;
  const payload = (
    typeof data === 'object' && data !== null ? data : {}
  ) as ApiErrorPayload;

  const detail = Array.isArray(payload.errors)
    ? payload.errors.map((e) => e.message).filter(Boolean).join(' ')
    : '';

  if (status === 400) {
    return {
      status,
      code: payload.code,
      message:
        detail ||
        payload.message ||
        'Please check the entered email and password and try again.',
    };
  }

  if (status === 401) {
    return {
      status,
      code: payload.code,
      message:
        payload.message || 'Invalid credentials or your Admin session expired.',
    };
  }

  if (status === 403) {
    return {
      status,
      code: payload.code,
      message:
        payload.message || 'Forbidden: ADMIN authorization is required.',
    };
  }

  if (status === 404) {
    return {
      status,
      code: payload.code,
      message:
        payload.message ||
        'Requested authentication endpoint was not found on the backend (HTTP 404).',
    };
  }

  if (status >= 500) {
    return {
      status,
      code: payload.code,
      message:
        detail ||
        payload.message ||
        `Backend or Vite proxy error (HTTP ${status}). Verify the Express API on port 5000 is healthy.`,
    };
  }

  return {
    status,
    code: payload.code,
    message: detail || payload.message || fallback,
  };
}

export async function loginAdminAccount(credentials: {
  email: string;
  password: string;
}): Promise<{ user: AdminUser; token: string }> {
  const response = await api.post<{
    success: boolean;
    message?: string;
    data?: { user?: unknown; token?: unknown };
  }>('/auth/login', credentials);

  const payload = response.data;
  if (
    !payload?.success ||
    !payload.data ||
    !isAdminUserShape(payload.data.user) ||
    typeof payload.data.token !== 'string' ||
    !payload.data.token
  ) {
    throw new Error(payload?.message || 'Unexpected response from /api/auth/login.');
  }

  if (payload.data.user.role !== 'ADMIN') {
    setAdminApiToken(null);
    throw new Error(
      `Access denied: account role "${payload.data.user.role}" is not authorized for the Admin Portal. ADMIN role required.`
    );
  }

  return {
    user: payload.data.user,
    token: payload.data.token,
  };
}

export async function verifyAdminSession(token: string): Promise<AdminUser> {
  const response = await api.get<{
    success: boolean;
    message?: string;
    data?: { user?: unknown };
  }>('/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });

  const payload = response.data;
  const candidate = payload?.data?.user;
  if (!payload?.success || !isAdminUserShape(candidate)) {
    throw new Error(payload?.message || 'Unable to verify Admin session.');
  }

  if (candidate.role !== 'ADMIN') {
    throw new Error(
      `Session rejected: role "${candidate.role}" lacks ADMIN privileges.`
    );
  }

  return candidate;
}

export async function fetchBackendHealth(): Promise<SystemHealth> {
  const response = await api.get<SystemHealth>('/health');
  return response.data;
}
