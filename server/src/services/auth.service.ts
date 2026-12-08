import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { AppError } from '../middleware/error.middleware';
import { USER_ROLES, User, UserRole } from '../models/user.model';
import { AuthenticatedUser, SafeUserDto } from '../types/auth.types';
import { LoginInput, RegisterInput } from '../validators/auth.validator';

const BCRYPT_SALT_ROUNDS = 10;
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

interface UserIdentityFields {
  _id: Types.ObjectId | string;
  name: string;
  email: string;
  role: UserRole;
}

export function toSafeUser(user: UserIdentityFields): SafeUserDto {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export function signAuthToken(userId: string, role: UserRole): string {
  const options: SignOptions = {
    subject: userId,
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };

  return jwt.sign({ role }, env.JWT_SECRET, options);
}

export function verifyAuthToken(token: string): AuthenticatedUser {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);

    if (typeof decoded !== 'object' || decoded === null) {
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
      phone: input.phone,
      passwordHash,
      role: input.role,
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
  if (!user) {
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, 401);
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isPasswordValid || !user.isActive) {
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, 401);
  }

  const token = signAuthToken(user._id.toString(), user.role);

  return {
    user: toSafeUser(user),
    token,
  };
}

export async function getCurrentUser(userId: string): Promise<SafeUserDto> {
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid or expired authentication token', 401);
  }

  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw new AppError('Account is inactive or no longer exists', 401);
  }

  return toSafeUser(user);
}
