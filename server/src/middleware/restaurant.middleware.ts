import { NextFunction, Request, RequestHandler, Response } from 'express';
import { Restaurant } from '../models/restaurant.model';
import '../types/auth.types';
import { asyncHandler } from '../utils/asyncHandler';
import { AppError } from './error.middleware';

export const requireApprovedRestaurant: RequestHandler = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    if (req.user.role !== 'RESTAURANT_REPRESENTATIVE') {
      throw new AppError('Restaurant representative role required', 403);
    }

    const restaurant = await Restaurant.findOne({ userId: req.user.id }).select(
      'applicationStatus'
    );

    if (!restaurant) {
      throw new AppError(
        'Restaurant onboarding application must be submitted first',
        403,
        'RESTAURANT_ONBOARDING_REQUIRED'
      );
    }

    if (restaurant.applicationStatus !== 'APPROVED') {
      throw new AppError(
        'Restaurant dashboard access is restricted until admin approval',
        403,
        'RESTAURANT_NOT_APPROVED'
      );
    }

    next();
  }
);
