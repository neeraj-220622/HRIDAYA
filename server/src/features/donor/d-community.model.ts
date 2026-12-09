import { HydratedDocument, Schema, Types, model } from 'mongoose';

export const COMMUNITY_ROLES = ['CREATOR', 'ADMIN', 'MEMBER'] as const;
export type CommunityRole = (typeof COMMUNITY_ROLES)[number];

export const MEMBERSHIP_STATUSES = [
  'PENDING',
  'ACTIVE',
  'REJECTED',
  'REMOVED',
] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export interface ICommunityMember {
  _id: Types.ObjectId;
  userId?: Types.ObjectId;
  name: string;
  role: CommunityRole;
  status: MembershipStatus;
  joinedAtLabel: string;
}

export interface ICommunityActivity {
  _id: Types.ObjectId;
  actorName: string;
  summary: string;
  timestampLabel: string;
}

export interface IDonorCommunity {
  name: string;
  area: string;
  city: string;
  description: string;
  creatorId?: Types.ObjectId;
  creatorName: string;
  members: ICommunityMember[];
  activities: ICommunityActivity[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type DonorCommunityDocument = HydratedDocument<IDonorCommunity>;

const communityMemberSchema = new Schema<ICommunityMember>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      required: true,
      enum: COMMUNITY_ROLES,
      default: 'MEMBER',
    },
    status: {
      type: String,
      required: true,
      enum: MEMBERSHIP_STATUSES,
      default: 'PENDING',
    },
    joinedAtLabel: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: false }
);

const communityActivitySchema = new Schema<ICommunityActivity>(
  {
    actorName: {
      type: String,
      required: true,
      trim: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    timestampLabel: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: false }
);

const donorCommunitySchema = new Schema<IDonorCommunity>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    area: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    creatorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    creatorName: {
      type: String,
      required: true,
      trim: true,
    },
    members: {
      type: [communityMemberSchema],
      default: [],
    },
    activities: {
      type: [communityActivitySchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

export const DonorCommunity = model<IDonorCommunity>(
  'DonorCommunity',
  donorCommunitySchema
);
