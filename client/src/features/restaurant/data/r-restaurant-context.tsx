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
import {
  getRestaurantApiErrorMessage,
  mapFoodOfferToDonationCard,
  restaurantService,
} from '../data/r-service';
import type {
  CreateFoodOfferDraft,
  DeliverySchedule,
  DonationDraft,
  ExploreQuickFilter,
  FoodOfferDeliveryMethod,
  FoodRequestItem,
  MatchingInstitutionNeed,
  RequestSearchFilters,
  RestaurantDonation,
  RestaurantFoodOffer,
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
  refreshWorkspace: () => Promise<void>;
  institutions: RestaurantInstitution[];
  requests: FoodRequestItem[];
  matchingNeeds: MatchingInstitutionNeed[];
  offers: RestaurantFoodOffer[];
  donations: RestaurantDonation[];
  isLoadingWorkspace: boolean;
  workspaceError: string | null;
  filters: RequestSearchFilters;
  quickFilter: ExploreQuickFilter;
  draft: DonationDraft | null;
  isSubmittingDonation: boolean;
  isSchedulingDelivery: boolean;
  setFilters: (next: RequestSearchFilters) => void;
  resetFilters: () => void;
  setQuickFilter: (next: ExploreQuickFilter) => void;
  setDraft: (draft: DonationDraft | null) => void;
  createFoodOffer: (
    offerDraft: CreateFoodOfferDraft
  ) => Promise<{ offer: RestaurantFoodOffer; deduplicated: boolean }>;
  publishFoodOffer: (offerId: string) => Promise<RestaurantFoodOffer>;
  cancelFoodOffer: (offerId: string, reason?: string) => Promise<RestaurantFoodOffer>;
  coordinateOfferDelivery: (
    offerId: string,
    payload: {
      method: FoodOfferDeliveryMethod;
      scheduledDate: string;
      scheduledTimeSlot: string;
      notes?: string;
    }
  ) => Promise<RestaurantFoodOffer>;
  submitDonation: (draft: DonationDraft) => Promise<RestaurantDonation>;
  scheduleDelivery: (
    donationId: string,
    schedule: DeliverySchedule
  ) => Promise<RestaurantDonation | null>;
  getInstitutionById: (id: string) => RestaurantInstitution | undefined;
  getRequestById: (id: string) => FoodRequestItem | undefined;
  getDonationById: (id: string) => RestaurantDonation | undefined;
  getOfferById: (id: string) => RestaurantFoodOffer | undefined;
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

  const [institutions, setInstitutions] = useState<RestaurantInstitution[]>([]);
  const [requests, setRequests] = useState<FoodRequestItem[]>([]);
  const [matchingNeeds, setMatchingNeeds] = useState<MatchingInstitutionNeed[]>([]);
  const [offers, setOffers] = useState<RestaurantFoodOffer[]>([]);
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState<boolean>(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [filters, setFilters] = useState<RequestSearchFilters>(DEFAULT_FILTERS);
  const [quickFilter, setQuickFilter] = useState<ExploreQuickFilter>('NEARBY');
  const [draft, setDraft] = useState<DonationDraft | null>(null);
  const [isSubmittingDonation, setIsSubmittingDonation] = useState(false);
  const [isSchedulingDelivery, setIsSchedulingDelivery] = useState(false);

  const loadOperationalData = useCallback(async (approved: boolean) => {
    if (!approved || allowDevPreview) {
      setOffers([]);
      setRequests([]);
      setMatchingNeeds([]);
      setInstitutions([]);
      return;
    }

    setIsLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const [loadedOffers, loadedNeeds] = await Promise.all([
        restaurantService.listFoodOffers(),
        restaurantService.listMatchingNeeds(),
      ]);
      setOffers(loadedOffers);
      setMatchingNeeds(loadedNeeds);

      const mappedRequests = loadedNeeds.map((n) => {
        const mappedCat: FoodRequestItem['foodCategory'] =
          n.category === 'GROCERIES' ? 'RAW_INGREDIENTS' : 'COOKED_MEALS';
        const mappedUnit: FoodRequestItem['unit'] = n.unit.toLowerCase().includes('kg')
          ? 'Kg'
          : n.unit.toLowerCase().includes('pack')
            ? 'Packs'
            : 'Meals';
        const mappedUrgency: FoodRequestItem['urgency'] =
          n.urgency === 'HIGH' ? 'URGENT' : n.urgency === 'MEDIUM' ? 'HIGH' : 'MEDIUM';

        return {
          id: n.id,
          institutionId: n.institutionId,
          institutionName: n.institutionName,
          institutionCategory: n.institutionType,
          institutionTypeLabel:
            n.institutionType === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home',
          foodTitle: n.title,
          foodCategory: mappedCat,
          foodCategoryLabel: n.category.replace(/_/g, ' '),
          description: n.description,
          totalQuantity: n.quantityRequired,
          fulfilledQuantity: Math.max(0, n.quantityRequired - n.unallocatedRemaining),
          remainingQuantity: n.unallocatedRemaining,
          unit: mappedUnit,
          distanceKm: 4,
          urgency: mappedUrgency,
          needByLabel: new Date(n.requiredByDate).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          needByIso: n.requiredByDate,
          foodPreference: 'Vegetarian' as const,
          imageVariant: 'rice-curry' as const,
        };
      });
      setRequests(mappedRequests);

      const instMap = new Map<string, RestaurantInstitution>();
      for (const n of loadedNeeds) {
        if (instMap.has(n.institutionId)) continue;
        instMap.set(n.institutionId, {
          id: n.institutionId,
          name: n.institutionName,
          category: n.institutionType,
          categoryLabel:
            n.institutionType === 'ORPHANAGE'
              ? 'Verified Orphanage'
              : 'Verified Old-Age Home',
          verified: true,
          distanceKm: 4,
          about: `Verified care facility in ${n.city || 'Bengaluru'}.`,
          residentsLabel: 'Verified Partner',
          establishedYear: 2026,
          address: n.address || `${n.area}, ${n.city}`,
          coverVariant:
            n.institutionType === 'ORPHANAGE' ? 'orphanage' : 'old-age-home',
          galleryItems: [],
        });
      }
      setInstitutions(Array.from(instMap.values()));
    } catch (err) {
      setWorkspaceError(
        getRestaurantApiErrorMessage(err, 'Unable to load restaurant offers and needs.')
      );
    } finally {
      setIsLoadingWorkspace(false);
    }
  }, [allowDevPreview]);

  const refreshRestaurant = useCallback(async () => {
    setIsLoadingRestaurant(true);
    setRestaurantError(null);
    try {
      const data = await getMyRestaurantApplication();
      setRestaurant(data);
      await loadOperationalData(data?.applicationStatus === 'APPROVED');
    } catch (err) {
      const parsed = parseAuthServiceError(
        err,
        'Unable to load restaurant details.'
      );
      setRestaurantError(parsed.message);
    } finally {
      setIsLoadingRestaurant(false);
    }
  }, [loadOperationalData]);

  const refreshWorkspace = useCallback(async () => {
    await loadOperationalData(restaurant?.applicationStatus === 'APPROVED');
  }, [loadOperationalData, restaurant?.applicationStatus]);

  useEffect(() => {
    void refreshRestaurant();
  }, [refreshRestaurant]);

  const restaurantName =
    restaurant?.restaurantName?.trim() || 'Restaurant Partner';

  const donations = useMemo(
    () => offers.map(mapFoodOfferToDonationCard),
    [offers]
  );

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

  const getOfferById = useCallback(
    (id: string) => offers.find((item) => item.id === id),
    [offers]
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

  const createFoodOffer = useCallback(
    async (
      offerDraft: CreateFoodOfferDraft
    ): Promise<{ offer: RestaurantFoodOffer; deduplicated: boolean }> => {
      if (allowDevPreview) {
        throw new Error('Transactions are disabled in Preview mode.');
      }
      setIsSubmittingDonation(true);
      try {
        const result = await restaurantService.createFoodOffer(offerDraft);
        await refreshWorkspace();
        return result;
      } finally {
        setIsSubmittingDonation(false);
      }
    },
    [allowDevPreview, refreshWorkspace]
  );

  const publishFoodOffer = useCallback(
    async (offerId: string): Promise<RestaurantFoodOffer> => {
      if (allowDevPreview) {
        throw new Error('Transactions are disabled in Preview mode.');
      }
      const updated = await restaurantService.publishFoodOffer(offerId);
      await refreshWorkspace();
      return updated;
    },
    [allowDevPreview, refreshWorkspace]
  );

  const cancelFoodOffer = useCallback(
    async (offerId: string, reason?: string): Promise<RestaurantFoodOffer> => {
      if (allowDevPreview) {
        throw new Error('Transactions are disabled in Preview mode.');
      }
      const updated = await restaurantService.cancelFoodOffer(offerId, reason);
      await refreshWorkspace();
      return updated;
    },
    [allowDevPreview, refreshWorkspace]
  );

  const coordinateOfferDelivery = useCallback(
    async (
      offerId: string,
      payload: {
        method: FoodOfferDeliveryMethod;
        scheduledDate: string;
        scheduledTimeSlot: string;
        notes?: string;
      }
    ): Promise<RestaurantFoodOffer> => {
      if (allowDevPreview) {
        throw new Error('Transactions are disabled in Preview mode.');
      }
      setIsSchedulingDelivery(true);
      try {
        const updated = await restaurantService.coordinateFoodOfferDelivery(
          offerId,
          payload
        );
        await refreshWorkspace();
        return updated;
      } finally {
        setIsSchedulingDelivery(false);
      }
    },
    [allowDevPreview, refreshWorkspace]
  );

  const submitDonation = useCallback(
    async (submittedDraft: DonationDraft): Promise<RestaurantDonation> => {
      if (allowDevPreview) {
        throw new Error('Transactions are disabled in Preview mode.');
      }
      setIsSubmittingDonation(true);
      try {
        const created = await restaurantService.submitDonation(submittedDraft);
        await refreshWorkspace();
        return created;
      } finally {
        setIsSubmittingDonation(false);
      }
    },
    [allowDevPreview, refreshWorkspace]
  );

  const scheduleDelivery = useCallback(
    async (
      donationId: string,
      schedule: DeliverySchedule
    ): Promise<RestaurantDonation | null> => {
      if (allowDevPreview) {
        throw new Error('Transactions are disabled in Preview mode.');
      }
      setIsSchedulingDelivery(true);
      try {
        const updated = await restaurantService.scheduleDelivery(
          donationId,
          schedule
        );
        await refreshWorkspace();
        return updated;
      } finally {
        setIsSchedulingDelivery(false);
      }
    },
    [allowDevPreview, refreshWorkspace]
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
      refreshWorkspace,
      institutions,
      requests,
      matchingNeeds,
      offers,
      donations,
      isLoadingWorkspace,
      workspaceError,
      filters,
      quickFilter,
      draft,
      isSubmittingDonation,
      isSchedulingDelivery,
      setFilters,
      resetFilters,
      setQuickFilter,
      setDraft,
      createFoodOffer,
      publishFoodOffer,
      cancelFoodOffer,
      coordinateOfferDelivery,
      submitDonation,
      scheduleDelivery,
      getInstitutionById,
      getRequestById,
      getDonationById,
      getOfferById,
      filterRequests,
    }),
    [
      allowDevPreview,
      basePath,
      cancelFoodOffer,
      coordinateOfferDelivery,
      createFoodOffer,
      donations,
      draft,
      filterRequests,
      filters,
      getDonationById,
      getInstitutionById,
      getOfferById,
      getRequestById,
      institutions,
      isLoadingRestaurant,
      isLoadingWorkspace,
      isSchedulingDelivery,
      isSubmittingDonation,
      matchingNeeds,
      offers,
      publishFoodOffer,
      quickFilter,
      refreshRestaurant,
      refreshWorkspace,
      requests,
      resetFilters,
      restaurant,
      restaurantError,
      restaurantName,
      scheduleDelivery,
      submitDonation,
      workspaceError,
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
