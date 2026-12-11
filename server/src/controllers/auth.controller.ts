import { Request, Response } from 'express';
import { AppError } from '../middleware/error.middleware';
import { validateAndStoreRestaurantDocuments } from '../middleware/upload.middleware';
import {
  authenticateWithGoogle,
  getCurrentUser,
  loginUser,
  registerUser,
} from '../services/auth.service';
import { registerTraditionalRestaurant } from '../services/restaurant.service';
import '../types/auth.types';
import { asyncHandler } from '../utils/asyncHandler';
import {
  googleAuthSchema,
  loginSchema,
  registerSchema,
} from '../validators/auth.validator';
import { traditionalRestaurantSignupSchema } from '../validators/restaurant.validator';

export const register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const input = registerSchema.parse(req.body);
  const user = await registerUser(input);

  res.status(201).json({
    success: true,
    message: 'Registration successful',
    data: {
      user,
    },
  });
});

export const login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const input = loginSchema.parse(req.body);
  const { user, token } = await loginUser(input);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user,
      token,
    },
  });
});

export const getMe = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }

  const user = await getCurrentUser(req.user.id);

  res.status(200).json({
    success: true,
    message: 'User fetched successfully',
    data: {
      user,
    },
  });
});

export const googleAuth = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const input = googleAuthSchema.parse(req.body);
  const { user, token, isNewUser } = await authenticateWithGoogle(input);

  res.status(isNewUser ? 201 : 200).json({
    success: true,
    message: isNewUser ? 'Google registration successful' : 'Google login successful',
    data: {
      user,
      token,
    },
  });
});

export const registerRestaurant = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = traditionalRestaurantSignupSchema.parse(req.body);
    const storedDocs = await validateAndStoreRestaurantDocuments(req);
    const { user, restaurant } = await registerTraditionalRestaurant(input, storedDocs);

    res.status(201).json({
      success: true,
      message: 'Restaurant registration submitted successfully',
      data: {
        user,
        restaurant,
      },
    });
  }
);
