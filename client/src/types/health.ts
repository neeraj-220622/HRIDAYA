export interface HealthCheckResponse {
  success: boolean;
  message: string;
  database: string;
  timestamp: string;
}

export function isValidHealthResponse(data: unknown): data is HealthCheckResponse {
  if (typeof data !== 'object' || data === null) {
    return false;
  }

  const candidate = data as Record<string, unknown>;
  return (
    typeof candidate.success === 'boolean' &&
    typeof candidate.message === 'string' &&
    typeof candidate.database === 'string' &&
    typeof candidate.timestamp === 'string'
  );
}
