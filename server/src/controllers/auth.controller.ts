import { Request, Response } from 'express';
import { AppError } from '../middleware/error.middleware';
import { validateAndStoreRestaurantDocuments } from '../middleware/upload.middleware';
import {
  authenticateWithGoogle,
  getCurrentUser,
  loginUser,
  registerUser,
  signAuthToken,
  verifyVerificationPendingToken,
} from '../services/auth.service';
import {
  resendVerificationChallenge,
  verifyEmailChallenge,
} from '../services/emailVerification.service';
import { registerTraditionalRestaurant } from '../services/restaurant.service';
import '../types/auth.types';
import { asyncHandler } from '../utils/asyncHandler';
import {
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  verifyEmailSchema,
} from '../validators/auth.validator';
import { traditionalRestaurantSignupSchema } from '../validators/restaurant.validator';

export const register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const input = registerSchema.parse(req.body);
  const user = await registerUser(input);

  res.status(201).json({
    success: true,
    message: 'Registration successful. Please verify your email address using the code sent to your inbox.',
    data: {
      user,
      requiresEmailVerification: true,
    },
  });
});

export const verifyEmail = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const input = verifyEmailSchema.parse(req.body);
  const result = await verifyEmailChallenge(input);
  const hydratedUser = await getCurrentUser(result.user.id).catch(() => result.user);

  let sessionToken: string | undefined;
  if (input.verificationToken) {
    const pending = verifyVerificationPendingToken(input.verificationToken);
    if (pending.id !== hydratedUser.id) {
      throw new AppError('Verification session does not match this account', 403);
    }
    sessionToken = signAuthToken(hydratedUser.id, hydratedUser.role);
  }

  res.status(200).json({
    success: true,
    message: sessionToken
      ? 'Email verified successfully. Redirecting to your HRIDAYA workspace...'
      : 'Email verified successfully. You can now sign in.',
    data: {
      user: hydratedUser,
      ...(sessionToken ? { token: sessionToken } : {}),
    },
  });
});

export const resendVerification = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = resendVerificationSchema.parse(req.body);
    const result = await resendVerificationChallenge(input.email);

    res.status(200).json({
      success: true,
      message: `A new verification code has been sent to ${result.email}.`,
      data: {
        email: result.email,
        cooldownSeconds: result.cooldownSeconds,
      },
    });
  }
);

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
  const { user, token, requiresEmailVerification, verificationToken, isNewUser } =
    await authenticateWithGoogle(input);

  res.status(isNewUser ? 201 : 200).json({
    success: true,
    message: requiresEmailVerification
      ? 'Google identity confirmed. Please enter the 6-digit verification code sent to your Gmail inbox.'
      : isNewUser
        ? 'Google registration successful'
        : 'Google login successful',
    data: {
      user,
      ...(token ? { token } : {}),
      requiresEmailVerification,
      ...(verificationToken ? { verificationToken } : {}),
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
      message: 'Restaurant registration submitted successfully. Please verify your email address before signing in.',
      data: {
        user,
        restaurant,
        requiresEmailVerification: true,
      },
    });
  }
);
