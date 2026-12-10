export const RESTAURANT_BUSINESS_TYPES = [
  'Restaurant',
  'Hotel Restaurant',
  'Café',
  'Bakery',
  'Cloud Kitchen',
  'Catering Service',
  'Other',
] as const;

export type RestaurantBusinessType = (typeof RESTAURANT_BUSINESS_TYPES)[number];

export const FSSAI_LICENCE_CATEGORIES = [
  'Basic Registration',
  'State Licence',
  'Central Licence',
] as const;

export type FssaiLicenceCategory = (typeof FSSAI_LICENCE_CATEGORIES)[number];

export interface SelectedDocumentMeta {
  fileName: string;
  fileSizeBytes: number;
  fileType: string;
  file?: File;
}

export interface RestaurantOnboardingFormData {
  // Step 1: Restaurant and Business Details
  restaurantName: string;
  legalBusinessName: string;
  businessType: RestaurantBusinessType;
  step1OwnerName: string;
  yearEstablished: string;
  numberOfOutlets: string;
  description: string;

  // Step 2: Owner and Contact Details
  ownerFullName: string;
  mobileNumber: string;
  landlineNumber: string;
  alternateContactPerson: string;
  alternateContactNumber: string;

  // Step 3: Restaurant Location
  doorOrBuilding: string;
  streetOrArea: string;
  cityOrTown: string;
  district: string;
  state: string;
  pinCode: string;
  googleMapsLocation: string;

  // Step 4: FSSAI and Identity Verification
  fssaiNumber: string;
  licenceCategory: FssaiLicenceCategory;
  fssaiCertificate: SelectedDocumentMeta | null;
  ownerIdProof: SelectedDocumentMeta | null;
}

export interface RestaurantSignupPrefill {
  name?: string;
  phone?: string;
  fromSignup?: boolean;
}
