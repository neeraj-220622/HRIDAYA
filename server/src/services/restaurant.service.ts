import bcrypt from 'bcryptjs';
import mongoose, { ClientSession, Types } from 'mongoose';
import { AppError } from '../middleware/error.middleware';
import {
  StoredPrivateDocument,
  deleteStoredDocumentFiles,
  persistRestaurantDocumentFile,
} from '../middleware/upload.middleware';
import {
  IPrivateDocumentMeta,
  Restaurant,
  RestaurantApplicationStatus,
} from '../models/restaurant.model';
import {
  ResolvedPrivateBinary,
  checkPrivateBinaryExists,
  openPrivateBinaryForDelivery,
} from './privateDocumentStorage.service';
import { User } from '../models/user.model';
import { SafeUserDto } from '../types/auth.types';
import {
  RestaurantDetailsInput,
  TraditionalRestaurantSignupInput,
} from '../validators/restaurant.validator';
import { toSafeUser } from './auth.service';
import { issueAndSendVerificationEmail } from './emailVerification.service';
import {
  extractCoordinatesFromTextOrUrl,
  isValidCoordinates,
  normalizeCoordinates,
} from './location.service';

const BCRYPT_SALT_ROUNDS = 10;

export interface SafeRestaurantDocumentItem {
  documentId: string;
  category: 'FSSAI_CERTIFICATE' | 'OWNER_IDENTITY_PROOF';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  fileAvailable: boolean;
}

export interface SafeRestaurantDto {
  id: string;
  userId: string;
  restaurantName: string;
  legalBusinessName?: string;
  businessType: string;
  ownerName: string;
  ownerFullName: string;
  mobileNumber: string;
  doorNumber: string;
  street: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  location?: {
    area?: string;
    latitude?: number;
    longitude?: number;
  };
  yearEstablished?: number;
  numberOfOutlets: number;
  description?: string;
  fssaiNumber: string;
  fssaiCategory: string;
  applicationStatus: RestaurantApplicationStatus;
  submittedAt: Date;
  rejectionReason?: string;
  correctionMessage?: string;
  documents?: SafeRestaurantDocumentItem[];
}

interface RestaurantSummaryFields {
  _id: Types.ObjectId | string;
  userId: Types.ObjectId | string;
  restaurantName: string;
  legalBusinessName?: string;
  businessType: string;
  ownerName: string;
  ownerFullName: string;
  mobileNumber: string;
  doorNumber: string;
  street: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  location?: {
    area?: string;
    latitude?: number;
    longitude?: number;
  };
  yearEstablished?: number;
  numberOfOutlets: number;
  description?: string;
  fssaiNumber: string;
  fssaiCategory: string;
  applicationStatus: RestaurantApplicationStatus;
  submittedAt: Date;
  rejectionReason?: string;
  correctionMessage?: string;
  privateDocuments?: {
    fssaiCertificate?: IPrivateDocumentMeta;
    ownerIdentityProof?: IPrivateDocumentMeta;
  };
}

export function toSafeRestaurant(
  doc: RestaurantSummaryFields,
  documents?: SafeRestaurantDocumentItem[]
): SafeRestaurantDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    restaurantName: doc.restaurantName,
    ...(doc.legalBusinessName ? { legalBusinessName: doc.legalBusinessName } : {}),
    businessType: doc.businessType,
    ownerName: doc.ownerName,
    ownerFullName: doc.ownerFullName,
    mobileNumber: doc.mobileNumber,
    doorNumber: doc.doorNumber,
    street: doc.street,
    city: doc.city,
    district: doc.district,
    state: doc.state,
    pinCode: doc.pinCode,
    ...(doc.location
      ? {
          location: {
            ...(doc.location.area ? { area: doc.location.area } : {}),
            ...(isValidCoordinates(doc.location.latitude, doc.location.longitude)
              ? {
                  latitude: doc.location.latitude,
                  longitude: doc.location.longitude,
                }
              : {}),
          },
        }
      : {}),
    ...(doc.yearEstablished !== undefined ? { yearEstablished: doc.yearEstablished } : {}),
    numberOfOutlets: doc.numberOfOutlets,
    ...(doc.description ? { description: doc.description } : {}),
    fssaiNumber: doc.fssaiNumber,
    fssaiCategory: doc.fssaiCategory,
    applicationStatus: doc.applicationStatus,
    submittedAt: doc.submittedAt,
    ...(doc.rejectionReason ? { rejectionReason: doc.rejectionReason } : {}),
    ...(doc.correctionMessage ? { correctionMessage: doc.correctionMessage } : {}),
    ...(documents ? { documents } : {}),
  };
}

async function resolveWithSelect<T>(
  queryOrDoc: T | { select: (fields: string) => Promise<T> },
  selectFields: string
): Promise<T> {
  if (
    queryOrDoc &&
    typeof queryOrDoc === 'object' &&
    'select' in queryOrDoc &&
    typeof queryOrDoc.select === 'function'
  ) {
    return queryOrDoc.select(selectFields);
  }
  return queryOrDoc as T;
}

async function buildRestaurantDocumentSummaries(
  privateDocuments?: RestaurantSummaryFields['privateDocuments']
): Promise<SafeRestaurantDocumentItem[]> {
  const entries: Array<{
    meta: IPrivateDocumentMeta;
    category: 'FSSAI_CERTIFICATE' | 'OWNER_IDENTITY_PROOF';
  }> = [];

  if (privateDocuments?.fssaiCertificate) {
    entries.push({
      meta: privateDocuments.fssaiCertificate,
      category: 'FSSAI_CERTIFICATE',
    });
  }
  if (privateDocuments?.ownerIdentityProof) {
    entries.push({
      meta: privateDocuments.ownerIdentityProof,
      category: 'OWNER_IDENTITY_PROOF',
    });
  }

  return Promise.all(
    entries.map(async ({ meta, category }) => ({
      documentId: meta.documentId,
      category,
      originalName: meta.originalName,
      mimeType: meta.mimeType,
      sizeBytes: meta.sizeBytes,
      fileAvailable: await checkPrivateBinaryExists({
        gridFsFileId: meta.gridFsFileId,
        storageKey: meta.storageKey,
      }),
    }))
  );
}

function isMongoDuplicateKeyError(error: unknown): {
  isDuplicate: boolean;
  keyPattern?: Record<string, unknown>;
} {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 11000
  ) {
    const keyPattern =
      'keyPattern' in error && typeof (error as { keyPattern: unknown }).keyPattern === 'object'
        ? ((error as { keyPattern: Record<string, unknown> }).keyPattern ?? undefined)
        : undefined;
    return { isDuplicate: true, keyPattern };
  }
  return { isDuplicate: false };
}

function isTransactionUnsupportedError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('transaction numbers are only allowed on a replica set') ||
    msg.includes('transactions are not supported')
  );
}

function buildRestaurantPayload(
  userId: Types.ObjectId | string,
  input: RestaurantDetailsInput,
  docs: {
    fssaiCertificate: StoredPrivateDocument;
    ownerIdentityProof: StoredPrivateDocument;
  }
) {
  return {
    userId,
    restaurantName: input.restaurantName,
    legalBusinessName: input.legalBusinessName,
    businessType: input.businessType,
    ownerName: input.ownerName,
    yearEstablished: input.yearEstablished,
    numberOfOutlets: input.numberOfOutlets,
    description: input.description,
    ownerFullName: input.ownerFullName,
    mobileNumber: input.mobileNumber,
    landlineNumber: input.landlineNumber,
    alternateContactPerson: input.alternateContactPerson,
    alternateContactNumber: input.alternateContactNumber,
    doorNumber: input.doorNumber,
    street: input.street,
    city: input.city,
    district: input.district,
    state: input.state,
    pinCode: input.pinCode,
    mapLocation: input.mapLocation,
    location: (() => {
      const coords =
        normalizeCoordinates(input.latitude, input.longitude) ??
        extractCoordinatesFromTextOrUrl(input.mapLocation);
      return {
        area: input.city,
        ...(coords
          ? { latitude: coords.latitude, longitude: coords.longitude }
          : {}),
      };
    })(),
    fssaiNumber: input.fssaiNumber,
    fssaiCategory: input.fssaiCategory,
    fssaiCertificateDocumentId: docs.fssaiCertificate.documentId,
    ownerIdentityDocumentId: docs.ownerIdentityProof.documentId,
    privateDocuments: {
      fssaiCertificate: docs.fssaiCertificate,
      ownerIdentityProof: docs.ownerIdentityProof,
    },
    applicationStatus: 'SUBMITTED' as const,
    submittedAt: new Date(),
  };
}

export async function registerTraditionalRestaurant(
  input: TraditionalRestaurantSignupInput,
  docs: {
    fssaiCertificate: StoredPrivateDocument;
    ownerIdentityProof: StoredPrivateDocument;
  }
): Promise<{ user: SafeUserDto; restaurant: SafeRestaurantDto }> {
  const storageRefs = [
    {
      storageKey: docs.fssaiCertificate.storageKey,
      gridFsFileId: docs.fssaiCertificate.gridFsFileId,
    },
    {
      storageKey: docs.ownerIdentityProof.storageKey,
      gridFsFileId: docs.ownerIdentityProof.gridFsFileId,
    },
  ];

  try {
    const existingEmailUser = await User.findOne({ email: input.email });
    if (existingEmailUser) {
      throw new AppError('An account with this email already exists', 409);
    }

    const existingFssai = await Restaurant.findOne({ fssaiNumber: input.fssaiNumber });
    if (existingFssai) {
      throw new AppError(
        'A restaurant application with this FSSAI number already exists',
        409,
        'DUPLICATE_FSSAI_NUMBER'
      );
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

    const createPair = async (session?: ClientSession) => {
      const userDocPayload = {
        name: input.name,
        email: input.email,
        phone: input.phone ?? input.mobileNumber,
        passwordHash,
        role: 'RESTAURANT_REPRESENTATIVE' as const,
        authProvider: 'LOCAL' as const,
        emailVerified: false,
      };

      const createdUser = session
        ? (await User.create([userDocPayload], { session }))[0]
        : await User.create(userDocPayload);

      const restaurantDocPayload = buildRestaurantPayload(
        createdUser._id,
        input,
        docs
      );

      try {
        const createdRestaurant = session
          ? (await Restaurant.create([restaurantDocPayload], { session }))[0]
          : await Restaurant.create(restaurantDocPayload);

        return {
          user: toSafeUser(createdUser),
          restaurant: toSafeRestaurant(createdRestaurant),
        };
      } catch (restaurantErr) {
        if (!session) {
          // Compensating rollback when running without multi-document transactions
          await User.deleteOne({ _id: createdUser._id }).catch(() => undefined);
        }
        throw restaurantErr;
      }
    };

    const finalizeAndSendEmail = async (outcome: {
      user: SafeUserDto;
      restaurant: SafeRestaurantDto;
    }) => {
      await issueAndSendVerificationEmail({
        userId: outcome.user.id,
        email: outcome.user.email,
        name: outcome.user.name,
        role: outcome.user.role,
      });
      return outcome;
    };

    if (typeof mongoose.startSession === 'function') {
      let session: ClientSession | null = null;
      try {
        session = await mongoose.startSession();
        let result: { user: SafeUserDto; restaurant: SafeRestaurantDto } | null = null;

        await session.withTransaction(async () => {
          result = await createPair(session ?? undefined);
        });

        if (result) {
          return await finalizeAndSendEmail(result);
        }
      } catch (txErr) {
        if (!isTransactionUnsupportedError(txErr)) {
          throw txErr;
        }
      } finally {
        if (session) {
          await session.endSession().catch(() => undefined);
        }
      }
    }

    return await finalizeAndSendEmail(await createPair());
  } catch (error) {
    await deleteStoredDocumentFiles(storageRefs);

    const dup = isMongoDuplicateKeyError(error);
    if (dup.isDuplicate) {
      if (dup.keyPattern && 'fssaiNumber' in dup.keyPattern) {
        throw new AppError(
          'A restaurant application with this FSSAI number already exists',
          409,
          'DUPLICATE_FSSAI_NUMBER'
        );
      }
      throw new AppError('An account or restaurant application already exists', 409);
    }

    throw error;
  }
}

export async function createGoogleRestaurantOnboarding(
  userId: string,
  input: RestaurantDetailsInput,
  docs: {
    fssaiCertificate: StoredPrivateDocument;
    ownerIdentityProof: StoredPrivateDocument;
  }
): Promise<SafeRestaurantDto> {
  const storageRefs = [
    {
      storageKey: docs.fssaiCertificate.storageKey,
      gridFsFileId: docs.fssaiCertificate.gridFsFileId,
    },
    {
      storageKey: docs.ownerIdentityProof.storageKey,
      gridFsFileId: docs.ownerIdentityProof.gridFsFileId,
    },
  ];

  try {
    if (!Types.ObjectId.isValid(userId)) {
      throw new AppError('Invalid authenticated user identifier', 401);
    }

    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      throw new AppError('Account is inactive or no longer exists', 401);
    }

    if (user.role !== 'RESTAURANT_REPRESENTATIVE') {
      throw new AppError(
        'Only restaurant representative accounts can submit restaurant onboarding',
        403
      );
    }

    const existingRestaurant = await Restaurant.findOne({ userId: user._id });
    if (existingRestaurant) {
      throw new AppError(
        'A restaurant application already exists for this account',
        409,
        'RESTAURANT_APPLICATION_EXISTS'
      );
    }

    const existingFssai = await Restaurant.findOne({ fssaiNumber: input.fssaiNumber });
    if (existingFssai) {
      throw new AppError(
        'A restaurant application with this FSSAI number already exists',
        409,
        'DUPLICATE_FSSAI_NUMBER'
      );
    }

    const createdRestaurant = await Restaurant.create(
      buildRestaurantPayload(user._id, input, docs)
    );

    return toSafeRestaurant(createdRestaurant);
  } catch (error) {
    await deleteStoredDocumentFiles(storageRefs);

    const dup = isMongoDuplicateKeyError(error);
    if (dup.isDuplicate) {
      if (dup.keyPattern && 'fssaiNumber' in dup.keyPattern) {
        throw new AppError(
          'A restaurant application with this FSSAI number already exists',
          409,
          'DUPLICATE_FSSAI_NUMBER'
        );
      }
      throw new AppError(
        'A restaurant application already exists for this account',
        409,
        'RESTAURANT_APPLICATION_EXISTS'
      );
    }

    throw error;
  }
}

export async function getMyRestaurantApplication(
  userId: string
): Promise<SafeRestaurantDto | null> {
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid authenticated user identifier', 401);
  }

  const restaurant = await resolveWithSelect<RestaurantSummaryFields | null>(
    Restaurant.findOne({ userId }) as unknown as RestaurantSummaryFields | null,
    '+privateDocuments'
  );
  if (!restaurant) {
    return null;
  }

  const documents = restaurant.privateDocuments
    ? await buildRestaurantDocumentSummaries(restaurant.privateDocuments)
    : undefined;

  return toSafeRestaurant(restaurant, documents);
}

export async function getPrivateRestaurantDocumentForAdmin(
  restaurantId: string,
  documentId: string
): Promise<{
  binary: ResolvedPrivateBinary;
  mimeType: string;
  originalName: string;
}> {
  if (!Types.ObjectId.isValid(restaurantId)) {
    throw new AppError('Invalid restaurant identifier', 400);
  }

  const restaurant = await resolveWithSelect<RestaurantSummaryFields | null>(
    Restaurant.findById(restaurantId) as unknown as RestaurantSummaryFields | null,
    '+privateDocuments'
  );
  if (!restaurant || !restaurant.privateDocuments) {
    throw new AppError('Restaurant or document not found', 404);
  }

  const candidates = [
    restaurant.privateDocuments.fssaiCertificate,
    restaurant.privateDocuments.ownerIdentityProof,
  ].filter((doc): doc is IPrivateDocumentMeta => Boolean(doc));

  const matched = candidates.find((doc) => doc.documentId === documentId);
  if (!matched) {
    throw new AppError('Requested verification document not found', 404);
  }

  const binary = await openPrivateBinaryForDelivery({
    gridFsFileId: matched.gridFsFileId,
    storageKey: matched.storageKey,
    originalFileName: matched.originalName,
  });

  return {
    binary,
    mimeType: matched.mimeType,
    originalName: matched.originalName,
  };
}

export async function getPrivateRestaurantDocumentForOwner(
  userId: string,
  documentId: string
): Promise<{
  binary: ResolvedPrivateBinary;
  mimeType: string;
  originalName: string;
}> {
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid authenticated user identifier', 401);
  }

  const restaurant = await resolveWithSelect<RestaurantSummaryFields | null>(
    Restaurant.findOne({ userId }) as unknown as RestaurantSummaryFields | null,
    '+privateDocuments'
  );
  if (!restaurant || !restaurant.privateDocuments) {
    throw new AppError('Restaurant or document not found', 404);
  }

  const candidates = [
    restaurant.privateDocuments.fssaiCertificate,
    restaurant.privateDocuments.ownerIdentityProof,
  ].filter((doc): doc is IPrivateDocumentMeta => Boolean(doc));

  const matched = candidates.find((doc) => doc.documentId === documentId);
  if (!matched) {
    throw new AppError('Requested verification document not found', 404);
  }

  const binary = await openPrivateBinaryForDelivery({
    gridFsFileId: matched.gridFsFileId,
    storageKey: matched.storageKey,
    originalFileName: matched.originalName,
  });

  return {
    binary,
    mimeType: matched.mimeType,
    originalName: matched.originalName,
  };
}

export async function reuploadPrivateRestaurantDocument(
  userId: string,
  documentId: string,
  file: Express.Multer.File
): Promise<SafeRestaurantDto> {
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid authenticated user identifier', 401);
  }

  const restaurant = await resolveWithSelect<
    (RestaurantSummaryFields & { save?: () => Promise<unknown> }) | null
  >(
    Restaurant.findOne({ userId }) as unknown as
      | (RestaurantSummaryFields & { save?: () => Promise<unknown> })
      | null,
    '+privateDocuments'
  );

  if (!restaurant || !restaurant.privateDocuments) {
    throw new AppError('Restaurant application or document record not found', 404);
  }

  const isFssai =
    restaurant.privateDocuments.fssaiCertificate?.documentId === documentId;
  const isIdentity =
    restaurant.privateDocuments.ownerIdentityProof?.documentId === documentId;

  if (!isFssai && !isIdentity) {
    throw new AppError('Requested verification document not found', 404);
  }

  const existingMeta = isFssai
    ? restaurant.privateDocuments.fssaiCertificate!
    : restaurant.privateDocuments.ownerIdentityProof!;
  const slotField = isFssai ? 'fssaiCertificate' : 'ownerIdentityProof';
  const docLabel = isFssai ? 'fssai' : 'identity';

  const savedReplacement = await persistRestaurantDocumentFile(
    file,
    docLabel,
    userId
  );

  const replacementMeta: IPrivateDocumentMeta = {
    documentId: existingMeta.documentId,
    storageKey: savedReplacement.storageKey,
    storageDriver: savedReplacement.storageDriver,
    ...(savedReplacement.gridFsFileId
      ? { gridFsFileId: savedReplacement.gridFsFileId }
      : {}),
    originalName: savedReplacement.originalName,
    mimeType: savedReplacement.mimeType,
    sizeBytes: savedReplacement.sizeBytes,
  };

  try {
    await Restaurant.updateOne(
      { _id: restaurant._id },
      {
        $set: {
          [`privateDocuments.${slotField}`]: replacementMeta,
        },
      }
    );
  } catch (err) {
    await deleteStoredDocumentFiles([
      {
        storageKey: savedReplacement.storageKey,
        gridFsFileId: savedReplacement.gridFsFileId,
      },
    ]).catch(() => undefined);
    throw err;
  }

  if (existingMeta.storageKey || existingMeta.gridFsFileId) {
    await deleteStoredDocumentFiles([
      {
        storageKey: existingMeta.storageKey,
        gridFsFileId: existingMeta.gridFsFileId,
      },
    ]).catch(() => undefined);
  }

  const updatedRestaurant = await resolveWithSelect<RestaurantSummaryFields | null>(
    Restaurant.findById(restaurant._id) as unknown as RestaurantSummaryFields | null,
    '+privateDocuments'
  );
  const target = updatedRestaurant ?? {
    ...restaurant,
    privateDocuments: {
      ...restaurant.privateDocuments,
      [slotField]: replacementMeta,
    },
  };
  const documents = target.privateDocuments
    ? await buildRestaurantDocumentSummaries(target.privateDocuments)
    : undefined;

  return toSafeRestaurant(target, documents);
}
