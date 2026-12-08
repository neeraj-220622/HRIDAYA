import { NextFunction, Request, RequestHandler, Response } from 'express';
import { UserRole } from '../models/user.model';
import { verifyAuthToken } from '../services/auth.service';
import '../types/auth.types';
import { AppError } from './error.middleware';

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    next(new AppError('Authentication token is required', 401));
    return;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1].trim()) {
    next(new AppError('Malformed authorization header', 401));
    return;
  }

  try {
    const authenticatedUser = verifyAuthToken(parts[1].trim());
    req.user = authenticatedUser;
    next();
  } catch (error) {
    next(error);
  }
}

export function authorizeRoles(...allowedRoles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('Insufficient permissions to access this resource', 403));
      return;
    }

    next();
  };
}
