import axios from 'axios';

function resolveOfficerApiBaseUrl(raw?: string): string {
  const trimmed = raw?.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '/api';
  }
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
}

const API_BASE_URL = resolveOfficerApiBaseUrl(
  import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL
);

let currentToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setApiToken(token: string | null): void {
  currentToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (currentToken) {
    config.headers.Authorization = `Bearer ${currentToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const requestUrl = error.config?.url ?? '';
      if (!requestUrl.includes('/auth/login') && onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
    }
    return Promise.reject(error);
  }
);

export function parseApiError(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      if (
        error.code === 'ECONNABORTED' ||
        error.code === 'ETIMEDOUT' ||
        error.message.toLowerCase().includes('timeout')
      ) {
        return 'Request timed out while waiting for the HRIDAYA backend server.';
      }
      return 'Unable to reach the HRIDAYA backend server. Verify the Express API is running.';
    }
    const data = error.response.data as
      | { message?: string; errors?: Array<{ message?: string }> }
      | undefined;
    const details = Array.isArray(data?.errors)
      ? data.errors.map((e) => e.message).filter(Boolean).join(' ')
      : '';
    if (details) {
      return details;
    }
    if (data?.message && data.message.trim().length > 0) {
      return data.message;
    }
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}
