import { HydratedDocument, Schema, model } from 'mongoose';

export const USER_ROLES = [
  'DONOR',
  'INSTITUTION_REPRESENTATIVE',
  'RESTAURANT_REPRESENTATIVE',
  'COMMUNITY_REPRESENTATIVE',
  'ADMIN',
  'VERIFICATION_OFFICER',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const AUTH_PROVIDERS = ['LOCAL', 'GOOGLE'] as const;
export type AuthProvider = (typeof AUTH_PROVIDERS)[number];

export interface IUserLocation {
  city?: string;
  area?: string;
  latitude?: number;
  longitude?: number;
}

export interface IUser {
  name: string;
  email: string;
  phone?: string;
  passwordHash?: string;
  authProvider: AuthProvider;
  googleId?: string;
  role: UserRole;
  isActive: boolean;
  emailVerified?: boolean;
  emailOtpVerified?: boolean;
  emailVerifiedAt?: Date | null;
  location?: IUserLocation;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<IUser>;

function stripPasswordHash(_doc: unknown, ret: Record<string, unknown>): Record<string, unknown> {
  delete ret.passwordHash;
  return ret;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [1, 'Name cannot be empty'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      // Note: unique: true configures a MongoDB unique index; it is not a Mongoose validator.
      unique: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      required: false,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: [
        function (this: IUser): boolean {
          return (this.authProvider ?? 'LOCAL') === 'LOCAL';
        },
        'Password hash is required',
      ],
      select: false,
    },
    authProvider: {
      type: String,
      enum: {
        values: AUTH_PROVIDERS,
        message: '{VALUE} is not a valid authentication provider',
      },
      default: 'LOCAL',
    },
    googleId: {
      type: String,
      trim: true,
      required: [
        function (this: IUser): boolean {
          return this.authProvider === 'GOOGLE';
        },
        'Google ID is required for Google accounts',
      ],
    },
    role: {
      type: String,
      required: [true, 'Role is required'],
      enum: {
        values: USER_ROLES,
        message: '{VALUE} is not a valid user role',
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    emailVerified: {
      type: Boolean,
      default: undefined,
    },
    emailOtpVerified: {
      type: Boolean,
      default: undefined,
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
    location: {
      type: {
        city: { type: String, trim: true },
        area: { type: String, trim: true },
        latitude: { type: Number, min: -90, max: 90 },
        longitude: { type: Number, min: -180, max: 180 },
      },
      _id: false,
      default: undefined,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: stripPasswordHash,
    },
    toObject: {
      transform: stripPasswordHash,
    },
  }
);

userSchema.index(
  { googleId: 1 },
  {
    unique: true,
    partialFilterExpression: { googleId: { $type: 'string' } },
  }
);

export const User = model<IUser>('User', userSchema);
