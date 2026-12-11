import { Request, Response } from 'express';
import { AppError } from '../middleware/error.middleware';
import { validateAndStoreRestaurantDocuments } from '../middleware/upload.middleware';
import {
  createGoogleRestaurantOnboarding,
  getMyRestaurantApplication,
  getPrivateRestaurantDocumentForAdmin,
  getPrivateRestaurantDocumentForOwner,
  reuploadPrivateRestaurantDocument,
} from '../services/restaurant.service';
import { sendPrivateBinaryResponse } from '../services/privateDocumentStorage.service';
import '../types/auth.types';
import { asyncHandler } from '../utils/asyncHandler';
import { restaurantDetailsSchema } from '../validators/restaurant.validator';

export const submitGoogleRestaurantOnboarding = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const input = restaurantDetailsSchema.parse(req.body);
    const storedDocs = await validateAndStoreRestaurantDocuments(req);
    const restaurant = await createGoogleRestaurantOnboarding(
      req.user.id,
      input,
      storedDocs
    );

    res.status(201).json({
      success: true,
      message: 'Restaurant onboarding application submitted successfully',
      data: {
        restaurant,
      },
    });
  }
);

export const getMyRestaurant = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const restaurant = await getMyRestaurantApplication(req.user.id);

    res.status(200).json({
      success: true,
      message: 'Restaurant application fetched successfully',
      data: {
        restaurant,
      },
    });
  }
);

export const verifyRestaurantDashboardAccess = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json({
      success: true,
      message: 'Restaurant dashboard access granted',
    });
  }
);

export const getRestaurantDocumentAdmin = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const id = String(req.params.id ?? '');
    const documentId = String(req.params.documentId ?? '');
    const doc = await getPrivateRestaurantDocumentForAdmin(id, documentId);

    sendPrivateBinaryResponse(res, {
      binary: doc.binary,
      mimeType: doc.mimeType,
      fileName: doc.originalName,
    });
  }
);

export const getMyRestaurantDocument = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }
    const documentId = String(req.params.documentId ?? '');
    const doc = await getPrivateRestaurantDocumentForOwner(req.user.id, documentId);

    sendPrivateBinaryResponse(res, {
      binary: doc.binary,
      mimeType: doc.mimeType,
      fileName: doc.originalName,
    });
  }
);

export const reuploadMyRestaurantDocument = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }
    if (!req.file) {
      throw new AppError('A replacement verification document file is required.', 400);
    }

    const documentId = String(req.params.documentId ?? '');
    const restaurant = await reuploadPrivateRestaurantDocument(
      req.user.id,
      documentId,
      req.file
    );

    res.status(200).json({
      success: true,
      message: 'Verification document replaced successfully',
      data: { restaurant },
    });
  }
);
