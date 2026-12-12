import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { AppError } from '../middleware/error.middleware';
import { Restaurant, RestaurantApplicationStatus } from '../models/restaurant.model';
import { USER_ROLES, User, UserRole } from '../models/user.model';
import { AuthenticatedUser, SafeUserDto } from '../types/auth.types';
import { verifyGoogleIdToken } from '../utils/googleAuth';
import { GoogleAuthInput, LoginInput, RegisterInput } from '../validators/auth.validator';
import { issueAndSendVerificationEmail } from './emailVerification.service';

const BCRYPT_SALT_ROUNDS = 10;
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

interface UserIdentityFields {
  _id: Types.ObjectId | string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified?: boolean;
}

export function toSafeUser(user: UserIdentityFields): SafeUserDto {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    ...(user.emailVerified !== undefined
      ? { emailVerified: user.emailVerified }
      : {}),
  };
}

async function attachRestaurantStatus(safeUser: SafeUserDto): Promise<SafeUserDto> {
  if (safeUser.role !== 'RESTAURANT_REPRESENTATIVE') {
    return safeUser;
  }

  const query = Restaurant.findOne({ userId: safeUser.id });
  const record =
    query && typeof (query as unknown as { select?: unknown }).select === 'function'
      ? await (
          query as unknown as {
            select: (fields: string) => Promise<{
              applicationStatus?: RestaurantApplicationStatus;
            } | null>;
          }
        ).select('applicationStatus')
      : await (query as unknown as Promise<{
          applicationStatus?: RestaurantApplicationStatus;
        } | null>);

  return {
    ...safeUser,
    restaurantApplicationStatus: record?.applicationStatus ?? null,
  };
}

export function signAuthToken(userId: string, role: UserRole): string {
  const options: SignOptions = {
    subject: userId,
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };

  return jwt.sign({ role }, env.JWT_SECRET, options);
}

export function signVerificationPendingToken(userId: string, role: UserRole): string {
  return jwt.sign({ role, purpose: 'EMAIL_VERIFICATION' }, env.JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
}

export function verifyVerificationPendingToken(token: string): AuthenticatedUser {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (typeof decoded !== 'object' || decoded === null) {
      throw new AppError('Invalid or expired verification session token', 401);
    }
    const subject = decoded.sub;
    const role = (decoded as { role?: unknown }).role;
    const purpose = (decoded as { purpose?: unknown }).purpose;

    if (
      purpose !== 'EMAIL_VERIFICATION' ||
      typeof subject !== 'string' ||
      !Types.ObjectId.isValid(subject) ||
      typeof role !== 'string' ||
      !(USER_ROLES as readonly string[]).includes(role)
    ) {
      throw new AppError('Invalid or expired verification session token', 401);
    }

    return {
      id: subject,
      role: role as UserRole,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('Invalid or expired verification session token', 401);
  }
}

export function verifyAuthToken(token: string): AuthenticatedUser {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);

    if (typeof decoded !== 'object' || decoded === null) {
      throw new AppError('Invalid or expired authentication token', 401);
    }

    const purpose = (decoded as { purpose?: unknown }).purpose;
    if (purpose !== undefined) {
      throw new AppError('Invalid or expired authentication token', 401);
    }

    const subject = decoded.sub;
    const role = (decoded as { role?: unknown }).role;

    if (
      typeof subject !== 'string' ||
      !Types.ObjectId.isValid(subject) ||
      typeof role !== 'string' ||
      !(USER_ROLES as readonly string[]).includes(role)
    ) {
      throw new AppError('Invalid or expired authentication token', 401);
    }

    return {
      id: subject,
      role: role as UserRole,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('Invalid or expired authentication token', 401);
  }
}

function isMongoDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 11000
  );
}

export async function registerUser(input: RegisterInput): Promise<SafeUserDto> {
  const existingUser = await User.findOne({ email: input.email });
  if (existingUser) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

  try {
    const createdUser = await User.create({
      name: input.name,
      email: input.email,
      ...(input.phone ? { phone: input.phone } : {}),
      passwordHash,
      role: input.role,
      emailVerified: false,
    });

    await issueAndSendVerificationEmail({
      userId: createdUser._id.toString(),
      email: createdUser.email,
      name: createdUser.name,
      role: createdUser.role,
    });

    return toSafeUser(createdUser);
  } catch (error) {
    if (isMongoDuplicateKeyError(error)) {
      throw new AppError('An account with this email already exists', 409);
    }
    throw error;
  }
}

export async function loginUser(
  input: LoginInput
): Promise<{ user: SafeUserDto; token: string }> {
  const user = await User.findOne({ email: input.email }).select('+passwordHash');
  if (!user || (user.authProvider ?? 'LOCAL') !== 'LOCAL' || !user.passwordHash) {
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, 401);
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isPasswordValid || !user.isActive) {
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, 401);
  }

  if (user.emailVerified === false) {
    throw new AppError(
      'Please verify your email address before signing in. Check your inbox for the verification code or request a new one.',
      403,
      'EMAIL_NOT_VERIFIED'
    );
  }

  const token = signAuthToken(user._id.toString(), user.role);

  return {
    user: await attachRestaurantStatus(toSafeUser(user)),
    token,
  };
}

export async function authenticateWithGoogle(
  input: GoogleAuthInput
): Promise<{
  user: SafeUserDto;
  token?: string;
  requiresEmailVerification: boolean;
  verificationToken?: string;
  isNewUser: boolean;
}> {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError('Google authentication is not configured on the server', 503);
  }

  const googleProfile = await verifyGoogleIdToken(input.credential, env.GOOGLE_CLIENT_ID);

  // Case A: Existing Google account
  const existingByGoogleId = await User.findOne({ googleId: googleProfile.googleId });
  if (existingByGoogleId) {
    if (!existingByGoogleId.isActive) {
      throw new AppError('Account is inactive or no longer exists', 401);
    }

    const needsHridayaOtp =
      existingByGoogleId.emailVerified !== true ||
      existingByGoogleId.emailOtpVerified !== true;

    if (needsHridayaOtp) {
      if (
        existingByGoogleId.emailVerified !== false ||
        existingByGoogleId.emailOtpVerified !== false
      ) {
        if (typeof User.findByIdAndUpdate === 'function') {
          await User.findByIdAndUpdate(existingByGoogleId._id, {
            $set: { emailVerified: false, emailOtpVerified: false },
          });
        }
        existingByGoogleId.emailVerified = false;
      }

      await issueAndSendVerificationEmail({
        userId: existingByGoogleId._id.toString(),
        email: existingByGoogleId.email,
        name: existingByGoogleId.name,
        role: existingByGoogleId.role,
      });

      const verificationToken = signVerificationPendingToken(
        existingByGoogleId._id.toString(),
        existingByGoogleId.role
      );

      return {
        user: await attachRestaurantStatus(toSafeUser(existingByGoogleId)),
        requiresEmailVerification: true,
        verificationToken,
        isNewUser: false,
      };
    }

    const token = signAuthToken(existingByGoogleId._id.toString(), existingByGoogleId.role);
    return {
      user: await attachRestaurantStatus(toSafeUser(existingByGoogleId)),
      token,
      requiresEmailVerification: false,
      isNewUser: false,
    };
  }

  // Case B: Check whether verified email collides with an existing account
  const existingByEmail = await User.findOne({ email: googleProfile.email });
  if (existingByEmail) {
    if ((existingByEmail.authProvider ?? 'LOCAL') === 'LOCAL') {
      throw new AppError(
        'An account with this email already exists. Please sign in with your email and password.',
        409,
        'ACCOUNT_LINK_REQUIRED'
      );
    }

    throw new AppError(
      'An account with this email is already linked to another Google identity.',
      409,
      'ACCOUNT_CONFLICT'
    );
  }

  if (!input.role) {
    throw new AppError(
      'Role selection is required to complete Google registration.',
      400,
      'REGISTRATION_DETAILS_REQUIRED'
    );
  }

  try {
    const createdUser = await User.create({
      name: googleProfile.name,
      email: googleProfile.email,
      ...(input.phone ? { phone: input.phone } : {}),
      role: input.role,
      authProvider: 'GOOGLE',
      googleId: googleProfile.googleId,
      emailVerified: false,
      emailOtpVerified: false,
    });

    await issueAndSendVerificationEmail({
      userId: createdUser._id.toString(),
      email: createdUser.email,
      name: createdUser.name,
      role: createdUser.role,
    });

    const verificationToken = signVerificationPendingToken(
      createdUser._id.toString(),
      createdUser.role
    );

    return {
      user: await attachRestaurantStatus(toSafeUser(createdUser)),
      requiresEmailVerification: true,
      verificationToken,
      isNewUser: true,
    };
  } catch (error) {
    if (isMongoDuplicateKeyError(error)) {
      const conflictingUser = await User.findOne({ email: googleProfile.email });
      if (conflictingUser && (conflictingUser.authProvider ?? 'LOCAL') === 'LOCAL') {
        throw new AppError(
          'An account with this email already exists. Please sign in with your email and password.',
          409,
          'ACCOUNT_LINK_REQUIRED'
        );
      }

      throw new AppError(
        'An account with this email or Google identity already exists.',
        409
      );
    }
    throw error;
  }
}

export async function getCurrentUser(userId: string): Promise<SafeUserDto> {
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid or expired authentication token', 401);
  }

  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw new AppError('Account is inactive or no longer exists', 401);
  }

  return attachRestaurantStatus(toSafeUser(user));
}
