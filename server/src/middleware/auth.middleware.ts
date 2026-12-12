import { NextFunction, Request, RequestHandler, Response } from 'express';
import { User, UserRole } from '../models/user.model';
import { verifyAuthToken } from '../services/auth.service';
import '../types/auth.types';
import { asyncHandler } from '../utils/asyncHandler';
import { AppError } from './error.middleware';

export const authenticate: RequestHandler = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new AppError('Authentication token is required', 401);
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1].trim()) {
      throw new AppError('Malformed authorization header', 401);
    }

    const authenticatedUser = verifyAuthToken(parts[1].trim());

    const userQuery = User.findById(authenticatedUser.id);
    const currentUser =
      userQuery &&
      typeof (userQuery as unknown as { select?: unknown }).select === 'function'
        ? await (
            userQuery as unknown as {
              select: (fields: string) => Promise<{
                _id?: { toString(): string };
                id?: string;
                role: UserRole;
                isActive: boolean;
                emailVerified?: boolean;
              } | null>;
            }
          ).select('role isActive emailVerified')
        : await (userQuery as unknown as Promise<{
            _id?: { toString(): string };
            id?: string;
            role: UserRole;
            isActive: boolean;
            emailVerified?: boolean;
          } | null>);

    if (!currentUser || !currentUser.isActive) {
      throw new AppError('Account is inactive or no longer exists', 401);
    }

    if (currentUser.emailVerified === false) {
      throw new AppError(
        'Please verify your email address before accessing your account.',
        403,
        'EMAIL_NOT_VERIFIED'
      );
    }

    const resolvedId =
      typeof currentUser.id === 'string'
        ? currentUser.id
        : (currentUser._id?.toString() ?? authenticatedUser.id);

    req.user = {
      id: resolvedId,
      role: currentUser.role,
    };

    next();
  }
);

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
