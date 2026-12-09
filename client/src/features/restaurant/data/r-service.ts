import type {
  DeliverySchedule,
  DonationDraft,
  FoodRequestItem,
  RestaurantDonation,
  RestaurantInstitution,
} from '../types/r-types';

/**
 * Service boundary for Restaurant operational APIs.
 * Institution food-request, donation, and delivery endpoints are not yet
 * implemented on the backend; methods return empty lists or explicit errors
 * rather than synthetic fallback data.
 */
export const restaurantService = {
  async listInstitutions(): Promise<RestaurantInstitution[]> {
    return [];
  },

  async listFoodRequests(): Promise<FoodRequestItem[]> {
    return [];
  },

  async listDonations(): Promise<RestaurantDonation[]> {
    return [];
  },

  async submitDonation(_draft: DonationDraft): Promise<RestaurantDonation> {
    throw new Error(
      'Food donation submission endpoint is not connected to the backend yet.'
    );
  },

  async scheduleDelivery(
    _donationId: string,
    _schedule: DeliverySchedule
  ): Promise<RestaurantDonation> {
    throw new Error(
      'Delivery coordination endpoint is not connected to the backend yet.'
    );
  },
};
