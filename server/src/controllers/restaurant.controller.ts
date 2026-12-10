import { Request, Response } from 'express';
import { AppError } from '../middleware/error.middleware';
import { validateAndStoreRestaurantDocuments } from '../middleware/upload.middleware';
import {
  createGoogleRestaurantOnboarding,
  getMyRestaurantApplication,
  getPrivateRestaurantDocumentForAdmin,
} from '../services/restaurant.service';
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

    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${doc.originalName.replace(/"/g, '')}"`
    );
    res.sendFile(doc.absolutePath);
  }
);
