import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code?: string;

  constructor(message: string, statusCode = 500, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.name = 'AppError';
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: 'Endpoint not found',
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: err.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      success: false,
      message: 'Invalid JSON request body',
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      ...(err.code ? { code: err.code } : {}),
      message: err.message,
    });
    return;
  }

  if (err instanceof Error && err.message === 'Origin not allowed by CORS') {
    res.status(403).json({
      success: false,
      message: 'CORS policy: Origin not allowed',
    });
    return;
  }

  if (isDuplicateKeyError(err)) {
    const isEmailConflict = err.keyPattern && 'email' in err.keyPattern;
    res.status(409).json({
      success: false,
      message: isEmailConflict
        ? 'An account with this email already exists'
        : 'Resource already exists',
    });
    return;
  }

  if (err instanceof Error && err.name === 'ValidationError') {
    res.status(400).json({
      success: false,
      message: err.message || 'Validation failed',
    });
    return;
  }

  const detail = err instanceof Error ? err.message : 'Unknown error';
  console.error('[Server Error] Unhandled request error:', detail);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
  });
}

function isDuplicateKeyError(
  err: unknown
): err is { code: number; keyPattern?: Record<string, unknown> } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: unknown }).code === 11000
  );
}
