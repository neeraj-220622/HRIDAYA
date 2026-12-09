import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getMyRestaurantApplication,
  parseAuthServiceError,
} from '../../../services/auth.service';
import type { RestaurantApplicationSummary } from '../../../types/auth';
import { restaurantService } from '../data/r-service';
import type {
  DeliverySchedule,
  DonationDraft,
  ExploreQuickFilter,
  FoodRequestItem,
  RequestSearchFilters,
  RestaurantDonation,
  RestaurantInstitution,
} from '../types/r-types';

const DEFAULT_FILTERS: RequestSearchFilters = {
  query: '',
  maxDistanceKm: null,
  institutionTypes: [],
  foodCategories: [],
  urgencies: [],
};

interface RestaurantContextValue {
  isPreviewMode: boolean;
  basePath: string;
  restaurant: RestaurantApplicationSummary | null;
  restaurantName: string;
  isLoadingRestaurant: boolean;
  restaurantError: string | null;
  refreshRestaurant: () => Promise<void>;
  institutions: RestaurantInstitution[];
  requests: FoodRequestItem[];
  donations: RestaurantDonation[];
  filters: RequestSearchFilters;
  quickFilter: ExploreQuickFilter;
  draft: DonationDraft | null;
  isSubmittingDonation: boolean;
  isSchedulingDelivery: boolean;
  setFilters: (next: RequestSearchFilters) => void;
  resetFilters: () => void;
  setQuickFilter: (next: ExploreQuickFilter) => void;
  setDraft: (draft: DonationDraft | null) => void;
  submitDonation: (draft: DonationDraft) => Promise<RestaurantDonation>;
  scheduleDelivery: (
    donationId: string,
    schedule: DeliverySchedule
  ) => Promise<RestaurantDonation | null>;
  getInstitutionById: (id: string) => RestaurantInstitution | undefined;
  getRequestById: (id: string) => FoodRequestItem | undefined;
  getDonationById: (id: string) => RestaurantDonation | undefined;
  filterRequests: (customFilters?: RequestSearchFilters) => FoodRequestItem[];
}

const RestaurantContext = createContext<RestaurantContextValue | undefined>(undefined);

const URGENCY_RANK: Record<FoodRequestItem['urgency'], number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
};

export function RestaurantProvider({
  children,
  isPreviewMode = false,
}: {
  children: ReactNode;
  isPreviewMode?: boolean;
}) {
  const allowDevPreview = isPreviewMode && import.meta.env.DEV;
  const basePath = allowDevPreview ? '/restaurant/preview' : '/restaurant';

  const [restaurant, setRestaurant] = useState<RestaurantApplicationSummary | null>(
    null
  );
  const [isLoadingRestaurant, setIsLoadingRestaurant] = useState<boolean>(true);
  const [restaurantError, setRestaurantError] = useState<string | null>(null);

  const [institutions] = useState<RestaurantInstitution[]>([]);
  const [requests] = useState<FoodRequestItem[]>([]);
  const [donations] = useState<RestaurantDonation[]>([]);
  const [filters, setFilters] = useState<RequestSearchFilters>(DEFAULT_FILTERS);
  const [quickFilter, setQuickFilter] = useState<ExploreQuickFilter>('NEARBY');
  const [draft, setDraft] = useState<DonationDraft | null>(null);
  const [isSubmittingDonation] = useState(false);
  const [isSchedulingDelivery] = useState(false);

  const refreshRestaurant = useCallback(async () => {
    setIsLoadingRestaurant(true);
    setRestaurantError(null);
    try {
      const data = await getMyRestaurantApplication();
      setRestaurant(data);
    } catch (err) {
      const parsed = parseAuthServiceError(
        err,
        'Unable to load restaurant details.'
      );
      setRestaurantError(parsed.message);
    } finally {
      setIsLoadingRestaurant(false);
    }
  }, []);

  useEffect(() => {
    void refreshRestaurant();
  }, [refreshRestaurant]);

  const restaurantName =
    restaurant?.restaurantName?.trim() || 'Restaurant Partner';

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const getInstitutionById = useCallback(
    (id: string) => institutions.find((item) => item.id === id),
    [institutions]
  );

  const getRequestById = useCallback(
    (id: string) => requests.find((item) => item.id === id),
    [requests]
  );

  const getDonationById = useCallback(
    (id: string) => donations.find((item) => item.id === id),
    [donations]
  );

  const filterRequests = useCallback(
    (customFilters?: RequestSearchFilters): FoodRequestItem[] => {
      const active = customFilters ?? filters;
      const q = active.query.trim().toLowerCase();

      const matched = requests.filter((req) => {
        if (q) {
          const haystack =
            `${req.institutionName} ${req.foodTitle} ${req.foodCategoryLabel} ${req.description}`.toLowerCase();
          if (!haystack.includes(q)) {
            return false;
          }
        }
        if (active.maxDistanceKm !== null && req.distanceKm > active.maxDistanceKm) {
          return false;
        }
        if (
          active.institutionTypes.length > 0 &&
          !active.institutionTypes.includes(req.institutionCategory)
        ) {
          return false;
        }
        if (
          active.foodCategories.length > 0 &&
          !active.foodCategories.includes(req.foodCategory)
        ) {
          return false;
        }
        if (active.urgencies.length > 0 && !active.urgencies.includes(req.urgency)) {
          return false;
        }
        return true;
      });

      return [...matched].sort((a, b) => {
        if (quickFilter === 'URGENT') {
          const rankDiff = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
          return rankDiff !== 0 ? rankDiff : a.distanceKm - b.distanceKm;
        }
        if (quickFilter === 'DATE') {
          return a.needByIso.localeCompare(b.needByIso);
        }
        return a.distanceKm - b.distanceKm;
      });
    },
    [filters, quickFilter, requests]
  );

  const submitDonation = useCallback(
    async (submittedDraft: DonationDraft): Promise<RestaurantDonation> => {
      if (allowDevPreview) {
        throw new Error('Transactions are disabled in Preview mode.');
      }
      return restaurantService.submitDonation(submittedDraft);
    },
    [allowDevPreview]
  );

  const scheduleDelivery = useCallback(
    async (
      donationId: string,
      schedule: DeliverySchedule
    ): Promise<RestaurantDonation | null> => {
      if (allowDevPreview) {
        throw new Error('Transactions are disabled in Preview mode.');
      }
      return restaurantService.scheduleDelivery(donationId, schedule);
    },
    [allowDevPreview]
  );

  const value = useMemo<RestaurantContextValue>(
    () => ({
      isPreviewMode: allowDevPreview,
      basePath,
      restaurant,
      restaurantName,
      isLoadingRestaurant,
      restaurantError,
      refreshRestaurant,
      institutions,
      requests,
      donations,
      filters,
      quickFilter,
      draft,
      isSubmittingDonation,
      isSchedulingDelivery,
      setFilters,
      resetFilters,
      setQuickFilter,
      setDraft,
      submitDonation,
      scheduleDelivery,
      getInstitutionById,
      getRequestById,
      getDonationById,
      filterRequests,
    }),
    [
      allowDevPreview,
      basePath,
      donations,
      draft,
      filterRequests,
      filters,
      getDonationById,
      getInstitutionById,
      getRequestById,
      institutions,
      isLoadingRestaurant,
      isSchedulingDelivery,
      isSubmittingDonation,
      quickFilter,
      refreshRestaurant,
      requests,
      resetFilters,
      restaurant,
      restaurantError,
      restaurantName,
      scheduleDelivery,
      submitDonation,
    ]
  );

  return (
    <RestaurantContext.Provider value={value}>{children}</RestaurantContext.Provider>
  );
}

export function useRestaurant(): RestaurantContextValue {
  const ctx = useContext(RestaurantContext);
  if (!ctx) {
    throw new Error('useRestaurant must be used within a RestaurantProvider.');
  }
  return ctx;
}
