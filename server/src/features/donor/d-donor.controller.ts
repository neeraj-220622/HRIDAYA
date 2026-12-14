import { Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { removeDonationPhotoFile } from './d-donation-upload';
import {
  addDriveInventory,
  completeDrive,
  confirmDonationReceipt,
  createCommunity,
  createCommunityDrive,
  createDonation,
  createSpecialOccasionRequest,
  getCommunityDetails,
  getCommunityDonations,
  getDonationById,
  getDonationPhotoForDonorOrInstitution,
  getDonorWorkspaceData,
  getNeedById,
  getOnboardingState,
  listCommunities,
  listDonorNeeds,
  listMyCommunities,
  listMyDonations,
  listMyOccasionRequests,
  requestToJoinCommunity,
  saveOnboardingProfile,
  scheduleDonationDelivery,
  scheduleDrivePickup,
  skipOnboardingForDonor,
  updateCommunityMemberStatus,
  updateDonorLocation,
} from './d-donor.service';
import {
  createCommunitySchema,
  createDonationSchema,
  createDriveSchema,
  createOccasionSchema,
  donorLocationQuerySchema,
  donorLocationSchema,
  donorOnboardingSchema,
  driveInventorySchema,
  drivePickupSchema,
  listCommunitiesQuerySchema,
  listNeedsQuerySchema,
  nearbyInstitutionsQuerySchema,
  scheduleDeliverySchema,
  updateMembershipSchema,
} from './d-donor.validator';
import { discoverNearbyVerifiedInstitutions } from './d-nearby-institutions.service';

function requireDonorId(req: Request): string {
  if (!req.user?.id) {
    throw new AppError('Authentication required', 401);
  }
  return req.user.id;
}

export const getWorkspace = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const locationQuery = donorLocationQuerySchema.parse(req.query);
    const data = await getDonorWorkspaceData(
      requireDonorId(req),
      req.user?.role,
      locationQuery
    );
    res.status(200).json({
      success: true,
      message: 'Donor workspace loaded successfully',
      data,
    });
  }
);

export const patchDonorLocation = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = donorLocationSchema.parse(req.body);
    const location = await updateDonorLocation(requireDonorId(req), input);
    res.status(200).json({
      success: true,
      message: 'Donor location updated successfully',
      data: location,
    });
  }
);

export const getNearbyInstitutions = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = nearbyInstitutionsQuerySchema.parse(req.query);
    const result = await discoverNearbyVerifiedInstitutions({
      userId: requireDonorId(req),
      requesterRole: req.user?.role,
      query,
    });
    res.status(200).json({
      success: true,
      message: 'Nearby verified institutions fetched successfully',
      data: result,
    });
  }
);

export const getOnboarding = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const onboarding = await getOnboardingState(requireDonorId(req));
    res.status(200).json({
      success: true,
      message: 'Onboarding status fetched successfully',
      data: onboarding,
    });
  }
);

export const upsertOnboarding = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = donorOnboardingSchema.parse(req.body);
    const onboarding = await saveOnboardingProfile(requireDonorId(req), input);
    res.status(200).json({
      success: true,
      message: 'Donor onboarding saved successfully',
      data: onboarding,
    });
  }
);

export const skipOnboarding = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const onboarding = await skipOnboardingForDonor(requireDonorId(req));
    res.status(200).json({
      success: true,
      message: 'Donor onboarding skipped for now',
      data: onboarding,
    });
  }
);

export const getNeeds = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = listNeedsQuerySchema.parse(req.query);
    const needs = await listDonorNeeds(query, req.user?.id);
    res.status(200).json({
      success: true,
      message: 'Needs fetched successfully',
      data: { needs },
    });
  }
);

export const getNeedByIdController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const locationQuery = donorLocationQuerySchema.parse(req.query);
    const need = await getNeedById(
      String(req.params.id),
      req.user?.id,
      locationQuery
    );
    res.status(200).json({
      success: true,
      message: 'Need fetched successfully',
      data: { need },
    });
  }
);

export const submitDonation = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    try {
      const input = createDonationSchema.parse(req.body);
      const idempotencyHeader = req.header('idempotency-key') ?? undefined;
      const result = await createDonation(requireDonorId(req), input, {
        idempotencyKey: idempotencyHeader,
        uploadedPhoto: req.uploadedDonationPhoto,
      });
      res.status(result.deduplicated ? 200 : 201).json({
        success: true,
        message: result.deduplicated
          ? 'Duplicate submission ignored cleanly; returning existing donation'
          : 'Donation submitted successfully',
        data: result,
      });
    } catch (error) {
      await removeDonationPhotoFile(req.uploadedDonationPhoto?.storageKey);
      throw error;
    }
  }
);

export const getDonationPhotoController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user?.id || !req.user?.role) {
      throw new AppError('Authentication required', 401);
    }
    const { buffer, mimeType, originalName } =
      await getDonationPhotoForDonorOrInstitution({
        requesterUserId: req.user.id,
        requesterRole: req.user.role,
        donationId: String(req.params.id),
      });
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${originalName}"`);
    res.status(200).send(buffer);
  }
);

export const getMyDonations = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const donations = await listMyDonations(requireDonorId(req));
    res.status(200).json({
      success: true,
      message: 'Donations fetched successfully',
      data: { donations },
    });
  }
);

export const getDonationByIdController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const donation = await getDonationById(
      requireDonorId(req),
      String(req.params.id)
    );
    res.status(200).json({
      success: true,
      message: 'Donation fetched successfully',
      data: { donation },
    });
  }
);

export const updateDonationDelivery = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = scheduleDeliverySchema.parse(req.body);
    const donation = await scheduleDonationDelivery(
      requireDonorId(req),
      String(req.params.id),
      input
    );
    res.status(200).json({
      success: true,
      message: 'Delivery schedule updated successfully',
      data: { donation },
    });
  }
);

export const confirmReceipt = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const donation = await confirmDonationReceipt(
      requireDonorId(req),
      String(req.params.id)
    );
    res.status(200).json({
      success: true,
      message: 'Donation receipt confirmed',
      data: { donation },
    });
  }
);

export const getCommunities = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = listCommunitiesQuerySchema.parse(req.query);
    const communities = await listCommunities(requireDonorId(req), query);
    res.status(200).json({
      success: true,
      message: 'Communities fetched successfully',
      data: { communities },
    });
  }
);

export const getMyCommunities = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const communities = await listMyCommunities(requireDonorId(req));
    res.status(200).json({
      success: true,
      message: 'Your communities fetched successfully',
      data: { communities },
    });
  }
);

export const getCommunityById = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await getCommunityDetails(
      requireDonorId(req),
      String(req.params.id)
    );
    res.status(200).json({
      success: true,
      message: 'Community details fetched successfully',
      data: result,
    });
  }
);

export const getCommunityDonationsController = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const donations = await getCommunityDonations(String(req.params.id));
    res.status(200).json({
      success: true,
      message: 'Community donations fetched successfully',
      data: { donations },
    });
  }
);

export const postCommunity = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = createCommunitySchema.parse(req.body);
    const community = await createCommunity(requireDonorId(req), input);
    res.status(201).json({
      success: true,
      message: 'Community created successfully',
      data: { community },
    });
  }
);

export const joinCommunity = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const community = await requestToJoinCommunity(
      requireDonorId(req),
      String(req.params.id)
    );
    res.status(200).json({
      success: true,
      message: 'Join request submitted successfully',
      data: { community },
    });
  }
);

export const patchCommunityMember = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = updateMembershipSchema.parse(req.body);
    const community = await updateCommunityMemberStatus(
      requireDonorId(req),
      String(req.params.id),
      String(req.params.memberId),
      input
    );
    res.status(200).json({
      success: true,
      message: 'Community membership updated successfully',
      data: { community },
    });
  }
);

export const postDrive = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = createDriveSchema.parse(req.body);
    const drive = await createCommunityDrive(requireDonorId(req), input);
    res.status(201).json({
      success: true,
      message: 'Community drive created successfully',
      data: { drive },
    });
  }
);

export const patchDriveInventory = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = driveInventorySchema.parse(req.body);
    const drive = await addDriveInventory(
      requireDonorId(req),
      String(req.params.id),
      input.addedItems
    );
    res.status(200).json({
      success: true,
      message: 'Drive inventory updated successfully',
      data: { drive },
    });
  }
);

export const patchDrivePickup = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = drivePickupSchema.parse(req.body);
    const drive = await scheduleDrivePickup(
      requireDonorId(req),
      String(req.params.id),
      `${input.scheduledDate} · ${input.timeWindow}`
    );
    res.status(200).json({
      success: true,
      message: 'Drive pickup scheduled successfully',
      data: { drive },
    });
  }
);

export const patchDriveComplete = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const drive = await completeDrive(
      requireDonorId(req),
      String(req.params.id)
    );
    res.status(200).json({
      success: true,
      message: 'Drive marked as completed',
      data: { drive },
    });
  }
);

export const postOccasionRequest = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = createOccasionSchema.parse(req.body);
    const occasionRequest = await createSpecialOccasionRequest(
      requireDonorId(req),
      input
    );
    res.status(201).json({
      success: true,
      message: 'Special occasion request submitted successfully',
      data: { occasionRequest },
    });
  }
);

export const getMyOccasions = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const occasionRequests = await listMyOccasionRequests(requireDonorId(req));
    res.status(200).json({
      success: true,
      message: 'Occasion requests fetched successfully',
      data: { occasionRequests },
    });
  }
);
