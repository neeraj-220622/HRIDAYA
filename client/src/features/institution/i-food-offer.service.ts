import api from '../../services/api';
import type {
  InstitutionFoodOfferDeliveryMethod,
  InstitutionFoodOfferItem,
} from './i-food-offer.types';

export async function fetchInstitutionFoodOffers(): Promise<{
  availableOffers: InstitutionFoodOfferItem[];
  acceptedOffers: InstitutionFoodOfferItem[];
}> {
  const response = await api.get<{
    data: {
      availableOffers: InstitutionFoodOfferItem[];
      acceptedOffers: InstitutionFoodOfferItem[];
    };
  }>('/institutions/food-offers');
  return response.data.data;
}

export async function fetchInstitutionFoodOfferById(
  offerId: string
): Promise<InstitutionFoodOfferItem> {
  const response = await api.get<{
    data: { offer: InstitutionFoodOfferItem };
  }>(`/food-offers/${offerId}`);
  return response.data.data.offer;
}

export async function acceptInstitutionFoodOffer(
  offerId: string,
  acceptedQuantity?: number
): Promise<InstitutionFoodOfferItem> {
  const response = await api.patch<{
    data: { offer: InstitutionFoodOfferItem };
  }>(`/institutions/food-offers/${offerId}/accept`, acceptedQuantity ? { acceptedQuantity } : {});
  return response.data.data.offer;
}

export async function rejectInstitutionFoodOffer(
  offerId: string,
  rejectionReason: string
): Promise<InstitutionFoodOfferItem> {
  const response = await api.patch<{
    data: { offer: InstitutionFoodOfferItem };
  }>(`/institutions/food-offers/${offerId}/reject`, { rejectionReason });
  return response.data.data.offer;
}

export async function coordinateInstitutionFoodOfferPickup(
  offerId: string,
  payload: {
    method: InstitutionFoodOfferDeliveryMethod;
    scheduledDate: string;
    scheduledTimeSlot: string;
    notes?: string;
  }
): Promise<InstitutionFoodOfferItem> {
  const response = await api.patch<{
    data: { offer: InstitutionFoodOfferItem };
  }>(`/institutions/food-offers/${offerId}/pickup`, payload);
  return response.data.data.offer;
}

export async function confirmInstitutionFoodOfferReceipt(
  offerId: string,
  payload: {
    receivedQuantity: number;
    receiptNotes?: string;
  }
): Promise<InstitutionFoodOfferItem> {
  const response = await api.patch<{
    data: { offer: InstitutionFoodOfferItem };
  }>(`/institutions/food-offers/${offerId}/confirm-receipt`, payload);
  return response.data.data.offer;
}

export async function cancelInstitutionFoodOffer(
  offerId: string
): Promise<InstitutionFoodOfferItem> {
  const response = await api.patch<{ data: { offer: InstitutionFoodOfferItem } }>(
    `/institutions/food-offers/${offerId}/cancel`
  );
  return response.data.data.offer;
}

export async function fetchFoodOfferPhotoBlob(photoUrl: string): Promise<string> {
  const cleaned = photoUrl.startsWith('/api/') ? photoUrl.slice(4) : photoUrl;
  const response = await api.get<Blob>(cleaned, { responseType: 'blob' });
  return URL.createObjectURL(response.data);
}
