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

export interface IUser {
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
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
      required: [true, 'Phone number is required'],
      trim: true,
      minlength: [1, 'Phone number cannot be empty'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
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

export const User = model<IUser>('User', userSchema);
