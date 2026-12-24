import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw, X } from 'lucide-react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAICompanionContext } from '../../components/chatbot/chatbot.context';
import { useAuth } from '../../context/AuthContext';
import { useAutoSync } from '../../hooks/useAutoSync';
import { DonorBackgroundBubbles } from './d-background-bubbles';
import { CommunitiesSection } from './d-communities-section';
import { CommunityDetail } from './d-community-detail';
import {
  addDriveInventoryApi,
  clearDonorOnboarding,
  completeDriveApi,
  confirmReceiptApi,
  createCommunityApi,
  createDriveApi,
  createOccasionApi,
  fetchCommunityDetailsApi,
  fetchDonationByIdApi,
  fetchNeedByIdApi,
  getDonorApiErrorMessage,
  getDonorOnboardingState,
  joinCommunityApi,
  loadDonorWorkspaceSnapshot,
  scheduleDeliveryApi,
  scheduleDrivePickupApi,
  submitDonationApi,
  updateCommunityMemberApi,
  updateDonorLocationApi,
} from './d-donor.service';
import type {
  CommunityDrivePreview,
  CreateCommunityDraft,
  CreateDriveDraft,
  CreateOccasionDraft,
  DeliveryScheduleDraft,
  DonorCommunityPreview,
  DonorDonationPreview,
  DonorNeedPreview,
  DonorOnboardingState,
  DonorWorkspaceTab,
  SpecialOccasionRequestPreview,
  SubmitDonationDraft,
  VerifiedInstitutionPreview,
} from './d-donor.types';
import { DriveDetail } from './d-drive-detail';
import { GivingSection } from './d-giving-section';
import { DonorHomeSection } from './d-home-section';
import { DonorNavigation } from './d-navigation';
import { NeedsBrowser } from './d-needs-browser';
import { NewDonationModal } from './d-new-donation-modal';
import { SpecialOccasionFlow } from './d-occasion-flow';
import { DonorProfileSection } from './d-profile-section';

export function DonorDashboard() {
  const { user, isLoading: isAuthLoading, authError, refreshCurrentUser, logout } =
    useAuth();
  const aiContext = useAICompanionContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState<DonorWorkspaceTab>(() => {
    const tabParam = searchParams.get('tab');
    const donationParam = searchParams.get('donationId');
    const needParam = searchParams.get('needId');
    if (donationParam) return 'giving';
    if (needParam) return 'explore';

    if (
      tabParam === 'home' ||
      tabParam === 'explore' ||
      tabParam === 'community' ||
      tabParam === 'giving' ||
      tabParam === 'profile'
    ) {
      return tabParam;
    }
    return 'home';
  });
  const [occasionMode, setOccasionMode] = useState<
    'none' | 'wizard' | 'tracking'
  >('none');

  const [onboardingState, setOnboardingState] = useState<DonorOnboardingState>(
    () => getDonorOnboardingState(user?.id)
  );
  const [needs, setNeeds] = useState<DonorNeedPreview[]>([]);
  const [institutions, setInstitutions] = useState<
    VerifiedInstitutionPreview[]
  >([]);
  const [communities, setCommunities] = useState<DonorCommunityPreview[]>([]);
  const [drives, setDrives] = useState<CommunityDrivePreview[]>([]);
  const [donations, setDonations] = useState<DonorDonationPreview[]>([]);
  const [occasionRequests, setOccasionRequests] = useState<
    SpecialOccasionRequestPreview[]
  >([]);
  const [donorLocation, setDonorLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [locationStatus, setLocationStatus] = useState<
    'IDLE' | 'CHECKING' | 'ENABLED' | 'DENIED' | 'UNAVAILABLE' | 'ERROR'
  >('IDLE');
  const [locationError, setLocationError] = useState<string | null>(null);
  const permissionQueryRef = useRef<Promise<PermissionStatus> | null>(null);
  const locationRequestRef = useRef<Promise<void> | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [hasLoadedWorkspace, setHasLoadedWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [selectedNeedId, setSelectedNeedId] = useState<string | null>(null);
  const [preselectedCommunityId, setPreselectedCommunityId] = useState<
    string | undefined
  >(undefined);
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(
    null
  );
  const [selectedCommunityDonations, setSelectedCommunityDonations] = useState<
    DonorDonationPreview[]
  >([]);
  const [isLoadingCommunityDetail, setIsLoadingCommunityDetail] =
    useState(false);
  const [communityDetailError, setCommunityDetailError] = useState<
    string | null
  >(null);
  const [selectedDriveId, setSelectedDriveId] = useState<string | null>(null);
  const [selectedDonationId, setSelectedDonationId] = useState<string | null>(
    () => searchParams.get('donationId')
  );
  const [isNewDonationModalOpen, setIsNewDonationModalOpen] = useState(false);

  const notificationNonce = (location.state as { notificationNonce?: number } | null)
    ?.notificationNonce;
  const chatbotNavNonce = (location.state as { chatbotNavNonce?: number } | null)
    ?.chatbotNavNonce;

  const didInitialParamSyncRef = useRef(false);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const donationParam = searchParams.get('donationId');
    const needParam = searchParams.get('needId');
    const actionParam = searchParams.get('action');

    if (
      !tabParam &&
      !donationParam &&
      !needParam &&
      !actionParam &&
      notificationNonce === undefined
    ) {
      if (didInitialParamSyncRef.current || chatbotNavNonce !== undefined) {
        setOccasionMode('none');
        setIsNewDonationModalOpen(false);
        setSelectedCommunityId(null);
        setSelectedDriveId(null);
        setSelectedNeedId(null);
        setSelectedDonationId(null);
        setActiveTab('home');
      }
      didInitialParamSyncRef.current = true;
      return;
    }

    didInitialParamSyncRef.current = true;

    setOccasionMode('none');
    setIsNewDonationModalOpen(false);
    setSelectedCommunityId(null);
    setSelectedDriveId(null);
    setWorkspaceError(null);

    if (donationParam) {
      setActiveTab('giving');
      setSelectedDonationId(donationParam);
      setSelectedNeedId(null);
      void fetchDonationByIdApi(donationParam)
        .then((fresh) => {
          setDonations((prev) => {
            const exists = prev.some((d) => d.id === fresh.id);
            return exists
              ? prev.map((d) => (d.id === fresh.id ? fresh : d))
              : [fresh, ...prev];
          });
        })
        .catch(() => {
          // Keep existing snapshot if single-record fetch fails
        });
      return;
    }

    if (needParam) {
      setActiveTab('explore');
      setSelectedNeedId(needParam);
      setSelectedDonationId(null);
      void fetchNeedByIdApi(
        needParam,
        donorLocation
          ? { lat: donorLocation.latitude, lng: donorLocation.longitude }
          : undefined
      )
        .then((fresh) => {
          setNeeds((prev) => {
            const exists = prev.some((n) => n.id === fresh.id);
            return exists
              ? prev.map((n) => (n.id === fresh.id ? fresh : n))
              : [fresh, ...prev];
          });
        })
        .catch(() => {
          // Keep existing snapshot if single-record fetch fails
        });
      return;
    }

    if (actionParam === 'donate') {
      setIsNewDonationModalOpen(true);
      return;
    }

    if (actionParam === 'occasion' && !isCommunityRep) {
      setOccasionMode('wizard');
      return;
    }

    if (
      tabParam === 'home' ||
      tabParam === 'explore' ||
      tabParam === 'community' ||
      tabParam === 'giving' ||
      tabParam === 'profile'
    ) {
      setIsNewDonationModalOpen(false);
      setOccasionMode('none');
      setActiveTab(tabParam);
      setSelectedDonationId(null);
      setSelectedNeedId(null);
      if (notificationNonce !== undefined) {
        void loadWorkspace(true);
      }
    }
  }, [searchParams, notificationNonce, chatbotNavNonce]);

  useEffect(() => {
    if (aiContext?.pendingPatch?.formId === 'donor_direct_offer') {
      setIsNewDonationModalOpen(true);
    }
  }, [aiContext?.pendingPatch]);

  useEffect(() => {
    const req = aiContext?.openFormRequest;
    if (req?.formId === 'donor_direct_offer') {
      setIsNewDonationModalOpen(true);
      aiContext?.clearOpenFormRequest(req.nonce);
    }
  }, [aiContext?.openFormRequest, aiContext]);

  const donorDisplayName =
    onboardingState.profile?.name ?? user?.name ?? 'Donor';

  const handleLogout = () => {
    clearDonorOnboarding(user?.id);
    logout();
  };

  const loadWorkspace = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoadingData(true);
    }
    setWorkspaceError(null);
    try {
      const snapshot = await loadDonorWorkspaceSnapshot(user?.id);
      setOnboardingState(snapshot.onboarding);
      setNeeds(snapshot.needs);
      setInstitutions(snapshot.institutions);
      setCommunities(snapshot.communities);
      setDrives(snapshot.drives);
      setDonations(snapshot.donations);
      setOccasionRequests(snapshot.occasionRequests);
      if (snapshot.donorLocation) {
        setDonorLocation(snapshot.donorLocation);
      }
      setHasLoadedWorkspace(true);
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(
          error,
          'Unable to connect to HRIDAYA server to load donor workspace.'
        )
      );
    } finally {
      setIsLoadingData(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useAutoSync(() => loadWorkspace(true), { enabled: Boolean(user?.id) });

  const loadCommunityDetail = useCallback(async (communityId: string) => {
    setIsLoadingCommunityDetail(true);
    setCommunityDetailError(null);
    try {
      const result = await fetchCommunityDetailsApi(communityId);
      setCommunities((prev) =>
        prev.map((c) => (c.id === result.community.id ? result.community : c))
      );
      setSelectedCommunityDonations(result.donations);
    } catch (error: unknown) {
      setCommunityDetailError(
        getDonorApiErrorMessage(
          error,
          'Unable to load community details and contributions.'
        )
      );
    } finally {
      setIsLoadingCommunityDetail(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedCommunityId) {
      setSelectedCommunityDonations([]);
      setCommunityDetailError(null);
      return;
    }
    void loadCommunityDetail(selectedCommunityId);
  }, [selectedCommunityId, loadCommunityDetail]);

  const handleRefreshSingleNeed = useCallback(
    async (needId: string) => {
      const fresh = await fetchNeedByIdApi(
        needId,
        donorLocation
          ? { lat: donorLocation.latitude, lng: donorLocation.longitude }
          : undefined
      );
      setNeeds((prev) => prev.map((n) => (n.id === needId ? fresh : n)));
    },
    [donorLocation]
  );

  const handleRequestLocation = useCallback((): Promise<void> => {
    if (locationRequestRef.current) return locationRequestRef.current;
    setLocationStatus('CHECKING');
    setLocationError(null);

    const request = (async () => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setLocationStatus('UNAVAILABLE');
        setLocationError('Location is unavailable in this browser.');
        return;
      }

      let position: GeolocationPosition;
      try {
        position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0,
          });
        });

      } catch (error) {
        const code = (error as { code?: number })?.code;
        if (code === 1) {
          setLocationStatus('DENIED');
          setLocationError('Location permission denied. Allow location in your browser site settings, then retry.');
        } else if (code === 2 || code === 3) {
          setLocationStatus('UNAVAILABLE');
          setLocationError('Device location is unavailable. Check device location settings and retry.');
        } else {
          setLocationStatus('ERROR');
          setLocationError('Could not retrieve your location. Please try again.');
        }
        return;
      }

      const coords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      if (
        !Number.isFinite(coords.latitude) ||
        coords.latitude < -90 || coords.latitude > 90 ||
        !Number.isFinite(coords.longitude) ||
        coords.longitude < -180 || coords.longitude > 180 ||
        (coords.latitude === 0 && coords.longitude === 0)
      ) {
        setLocationStatus('ERROR');
        setLocationError('The device returned invalid location coordinates. Please retry.');
        return;
      }

      setDonorLocation(coords);
      setLocationStatus('ENABLED');
      try {
        await updateDonorLocationApi(coords);
        // A valid device fix is enough to enable location; persistence and the
        // workspace refresh continue without leaving the status in CHECKING.
        const snapshot = await loadDonorWorkspaceSnapshot(user?.id, {
          lat: coords.latitude,
          lng: coords.longitude,
        });
        setNeeds(snapshot.needs);
        setInstitutions(snapshot.institutions);
        setWorkspaceError(null);
      } catch {
        setLocationStatus('ERROR');
        setLocationError('Location was detected, but HRIDAYA could not save it or refresh Explore. Please retry.');
        setWorkspaceError('Location was detected but could not be saved or used to refresh Explore. Please retry.');
      }
    })();

    const trackedRequest = request.finally(() => {
      if (locationRequestRef.current === trackedRequest) {
        locationRequestRef.current = null;
      }
    });
    locationRequestRef.current = trackedRequest;
    return trackedRequest;
  }, [user?.id]);

  useEffect(() => {
    if (!hasLoadedWorkspace) return;
    if (typeof navigator === 'undefined') {
      setLocationStatus('UNAVAILABLE');
      return;
    }
    const permissions = navigator.permissions;
    if (!permissions?.query) {
      // Without Permissions API support, wait for the donor to request a fix.
      setLocationStatus('IDLE');
      return;
    }

    try {
      permissionQueryRef.current ??= permissions.query({ name: 'geolocation' });
    } catch {
      setLocationStatus('IDLE');
      return;
    }
    void permissionQueryRef.current.then((permission) => {
      if (permission.state === 'denied') {
        setLocationStatus('DENIED');
        setLocationError('Location permission denied. Allow location in your browser site settings, then retry.');
      } else if (permission.state === 'granted') {
        const validSavedLocation = donorLocation &&
          Number.isFinite(donorLocation.latitude) &&
          donorLocation.latitude >= -90 && donorLocation.latitude <= 90 &&
          Number.isFinite(donorLocation.longitude) &&
          donorLocation.longitude >= -180 && donorLocation.longitude <= 180 &&
          !(donorLocation.latitude === 0 && donorLocation.longitude === 0);
        if (validSavedLocation) {
          setLocationStatus('ENABLED');
          setLocationError(null);
        } else {
          // One shared request promise makes this safe under StrictMode and rerenders.
          void handleRequestLocation();
        }
      } else {
        setLocationStatus('IDLE');
      }
      permission.onchange = () => {
        if (permission.state === 'denied') {
          setLocationStatus('DENIED');
          setLocationError('Location permission denied. Allow location in your browser site settings, then retry.');
        } else if (permission.state === 'prompt') {
          setLocationStatus('IDLE');
          setLocationError(null);
        }
      };
    }).catch(() => {
      setLocationStatus('IDLE');
    });
  }, [hasLoadedWorkspace, donorLocation, handleRequestLocation]);

  const isCommunityRep = user?.role === 'COMMUNITY_REPRESENTATIVE';

  if (
    !isLoadingData &&
    hasLoadedWorkspace &&
    user &&
    !isCommunityRep &&
    !onboardingState.resolved &&
    !workspaceError
  ) {
    return <Navigate to="/donor/onboarding" replace />;
  }

  const activeCommunities = communities.filter(
    (c) => c.currentUserStatus === 'ACTIVE'
  );
  const selectedNeed = needs.find((n) => n.id === selectedNeedId) ?? null;
  const selectedCommunity =
    communities.find((c) => c.id === selectedCommunityId) ?? null;
  const selectedDrive = drives.find((d) => d.id === selectedDriveId) ?? null;

  const handleTabChange = (tab: DonorWorkspaceTab) => {
    setActiveTab(tab);
    setOccasionMode('none');
    setIsNewDonationModalOpen(false);
    setSelectedNeedId(null);
    setSelectedCommunityId(null);
    setSelectedDriveId(null);
    setSelectedDonationId(null);
    setWorkspaceError(null);
    if (tab !== 'explore') {
      setPreselectedCommunityId(undefined);
    }
    setSearchParams(tab === 'home' ? {} : { tab }, { replace: true });
  };

  const handleNewDonationFromHeader = () => {
    setWorkspaceError(null);
    setIsNewDonationModalOpen(true);
  };

  const handleSubmitDonation = async (
    draft: SubmitDonationDraft
  ): Promise<boolean> => {
    setWorkspaceError(null);
    try {
      const { donation, need } = await submitDonationApi(draft);
      if (need) {
        setNeeds((prev) => prev.map((n) => (n.id === need.id ? need : n)));
      }
      setDonations((prev) => [
        donation,
        ...prev.filter((existing) => existing.id !== donation.id),
      ]);

      if ('communityId' in draft && draft.communityId) {
        const refreshed = await loadDonorWorkspaceSnapshot(user?.id);
        setCommunities(refreshed.communities);
      }

      setSelectedNeedId(null);
      setPreselectedCommunityId(undefined);
      setSelectedDonationId(donation.id);
      setActiveTab('giving');
      setSearchParams(
        { tab: 'giving', donationId: donation.id },
        { replace: true }
      );
      return true;
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to submit donation.')
      );
      return false;
    }
  };

  const handleScheduleDelivery = async (
    draft: DeliveryScheduleDraft
  ): Promise<boolean> => {
    setWorkspaceError(null);
    try {
      const updated = await scheduleDeliveryApi(draft.donationId, {
        method: draft.method,
        scheduledDate: draft.scheduledDate,
        scheduledTimeSlot: draft.scheduledTimeSlot,
      });
      setDonations((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d))
      );
      return true;
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to schedule delivery.')
      );
      return false;
    }
  };

  const handleConfirmReceipt = async (donationId: string): Promise<boolean> => {
    setWorkspaceError(null);
    try {
      const updated = await confirmReceiptApi(donationId);
      setDonations((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d))
      );
      return true;
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to confirm receipt.')
      );
      return false;
    }
  };

  const handleCreateCommunity = async (
    draft: CreateCommunityDraft
  ): Promise<boolean> => {
    setWorkspaceError(null);
    try {
      const created = await createCommunityApi(draft);
      setCommunities((prev) => [created, ...prev]);
      setSelectedCommunityId(created.id);
      return true;
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to create community.')
      );
      return false;
    }
  };

  const handleJoinCommunity = async (communityId: string) => {
    setWorkspaceError(null);
    try {
      const updated = await joinCommunityApi(communityId);
      setCommunities((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to submit join request.')
      );
    }
  };

  const handleUpdateMemberStatus = async (
    communityId: string,
    memberId: string,
    nextStatus: 'ACTIVE' | 'REJECTED' | 'REMOVED'
  ) => {
    setWorkspaceError(null);
    try {
      const updated = await updateCommunityMemberApi(
        communityId,
        memberId,
        nextStatus
      );
      setCommunities((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to update community membership.')
      );
    }
  };

  const handleCreateDrive = async (draft: CreateDriveDraft) => {
    setWorkspaceError(null);
    try {
      const created = await createDriveApi(draft);
      setDrives((prev) => [created, ...prev]);
      setCommunities((prev) =>
        prev.map((c) =>
          c.id === created.communityId
            ? { ...c, activeDriveCount: c.activeDriveCount + 1 }
            : c
        )
      );
      setSelectedDriveId(created.id);
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to create community drive.')
      );
    }
  };

  const handleLogDriveInventory = async (driveId: string, addedItems: number) => {
    setWorkspaceError(null);
    try {
      const updated = await addDriveInventoryApi(driveId, addedItems);
      setDrives((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d))
      );
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to update drive inventory.')
      );
    }
  };

  const handleScheduleDrivePickup = async (
    driveId: string,
    scheduleLabel: string
  ) => {
    setWorkspaceError(null);
    try {
      const [scheduledDate = scheduleLabel, timeWindow = '10:00 AM – 12:00 PM'] =
        scheduleLabel.split(' · ');
      const updated = await scheduleDrivePickupApi(
        driveId,
        scheduledDate,
        timeWindow
      );
      setDrives((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d))
      );
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to schedule drive pickup.')
      );
    }
  };

  const handleCompleteDrive = async (driveId: string) => {
    setWorkspaceError(null);
    try {
      const updated = await completeDriveApi(driveId);
      setDrives((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d))
      );
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to complete drive.')
      );
    }
  };

  const handleSubmitOccasionRequest = async (
    draft: CreateOccasionDraft
  ): Promise<SpecialOccasionRequestPreview> => {
    setWorkspaceError(null);
    try {
      const created = await createOccasionApi(draft);
      setOccasionRequests((prev) => [created, ...prev]);
      return created;
    } catch (error: unknown) {
      const message = getDonorApiErrorMessage(
        error,
        'Unable to submit special occasion request.'
      );
      setWorkspaceError(message);
      throw new Error(message);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#F6E8DF] pb-16 text-[#2B1A12] md:pb-0">
      <DonorBackgroundBubbles />

      <DonorNavigation
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onNewDonation={handleNewDonationFromHeader}
        user={user}
      />

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {workspaceError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-2xl border border-[#A8382A]/35 bg-[#A8382A]/10 px-4 py-3 text-xs leading-relaxed text-[#A8382A]"
          >
            <div className="flex items-start gap-2">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{workspaceError}</span>
            </div>
            <button
              type="button"
              onClick={() => setWorkspaceError(null)}
              aria-label="Dismiss error"
              className="shrink-0 cursor-pointer rounded-full p-1 hover:bg-[#FCF4EE]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {isLoadingData ? (
          <div
            role="status"
            className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-10 text-center text-sm font-medium text-[#8A6A5C]"
          >
            Loading donor workspace from MongoDB...
          </div>
        ) : !hasLoadedWorkspace && workspaceError ? (
          <div
            role="alert"
            className="mx-auto max-w-lg space-y-4 rounded-[24px] border border-[#A8382A]/30 bg-[#FCF4EE] p-8 text-center shadow-[0_4px_18px_rgba(80,40,20,0.08)]"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#A8382A]/12 text-[#A8382A]">
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl text-[#2B1A12]">
              Unable to connect to HRIDAYA
            </h2>
            <p className="text-sm text-[#8A6A5C]">{workspaceError}</p>
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[#3A2016] px-6 py-2.5 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry Connection
            </button>
          </div>
        ) : !isCommunityRep && occasionMode !== 'none' ? (
          <div className="auth-copy-transition">
            <SpecialOccasionFlow
              institutions={institutions}
              requests={occasionRequests}
              initialScreen={occasionMode}
              onBackHome={() => setOccasionMode('none')}
              onSubmitRequest={handleSubmitOccasionRequest}
            />
          </div>
        ) : (
          <div key={activeTab} className="auth-copy-transition">
            {activeTab === 'home' && (
              <DonorHomeSection
                donorName={donorDisplayName}
                isCommunityRep={isCommunityRep}
                urgentNeeds={needs}
                occasionRequests={occasionRequests}
                onDonateToNeed={() => handleTabChange('explore')}
                onStartSpecialOccasion={() => {
                  if (!isCommunityRep) {
                    setOccasionMode('wizard');
                  }
                }}
                onOpenMyGiving={() => handleTabChange('giving')}
                onOpenMyCommunity={() => handleTabChange('community')}
                onSelectNeed={(need) => {
                  setSelectedNeedId(need.id);
                  setActiveTab('explore');
                  setSearchParams(
                    { tab: 'explore', needId: need.id },
                    { replace: true }
                  );
                }}
                onViewOccasionRequests={() => {
                  if (!isCommunityRep) {
                    setOccasionMode('tracking');
                  }
                }}
              />
            )}

            {activeTab === 'explore' && (
              <NeedsBrowser
                needs={needs}
                donorName={donorDisplayName}
                donorLocation={donorLocation}
                activeCommunities={activeCommunities}
                selectedNeed={selectedNeed}
                initialCommunityId={preselectedCommunityId}
                onSelectNeed={(need) => {
                  if (need) {
                    setNeeds((prev) =>
                      prev.some((existing) => existing.id === need.id)
                        ? prev.map((existing) =>
                            existing.id === need.id ? need : existing
                          )
                        : [need, ...prev]
                    );
                  }
                  const nextId = need ? need.id : null;
                  setSelectedNeedId(nextId);
                  setSearchParams(
                    nextId
                      ? { tab: 'explore', needId: nextId }
                      : { tab: 'explore' },
                    { replace: true }
                  );
                }}
                onRefreshNeed={handleRefreshSingleNeed}
                onRequestLocation={handleRequestLocation}
                locationStatus={locationStatus}
                locationError={locationError}
                onSubmitDonation={handleSubmitDonation}
              />
            )}

            {activeTab === 'community' &&
              (selectedDrive ? (
                <DriveDetail
                  drive={selectedDrive}
                  onBack={() => setSelectedDriveId(null)}
                  onLogInventory={(id, added) =>
                    void handleLogDriveInventory(id, added)
                  }
                  onSchedulePickup={(id, label) =>
                    void handleScheduleDrivePickup(id, label)
                  }
                  onCompleteDrive={(id) => void handleCompleteDrive(id)}
                  onViewContributions={() => {
                    setSelectedDriveId(null);
                    setActiveTab('giving');
                  }}
                />
              ) : selectedCommunity ? (
                <CommunityDetail
                  community={selectedCommunity}
                  communityDonations={selectedCommunityDonations}
                  isLoadingDonations={isLoadingCommunityDetail}
                  donationsError={communityDetailError}
                  onRetryDonations={() =>
                    void loadCommunityDetail(selectedCommunity.id)
                  }
                  onBack={() => setSelectedCommunityId(null)}
                  onJoinRequest={(id) => void handleJoinCommunity(id)}
                  onUpdateMemberStatus={(cid, mid, status) =>
                    void handleUpdateMemberStatus(cid, mid, status)
                  }
                  onContributeForCommunity={(communityId) => {
                    const firstNeedId = needs[0]?.id ?? null;
                    setPreselectedCommunityId(communityId);
                    setSelectedCommunityId(null);
                    setSelectedNeedId(firstNeedId);
                    setActiveTab('explore');
                    setSearchParams(
                      firstNeedId
                        ? { tab: 'explore', needId: firstNeedId }
                        : { tab: 'explore' },
                      { replace: true }
                    );
                  }}
                />
              ) : (
                <CommunitiesSection
                  communities={communities}
                  drives={drives}
                  institutions={institutions}
                  onCreateCommunity={handleCreateCommunity}
                  onJoinCommunity={(id) => void handleJoinCommunity(id)}
                  onCreateDrive={(draft) => void handleCreateDrive(draft)}
                  onSelectCommunity={(comm) => setSelectedCommunityId(comm.id)}
                  onSelectDrive={(drive) => setSelectedDriveId(drive.id)}
                />
              ))}

            {activeTab === 'giving' && (
              <GivingSection
                donations={donations}
                selectedDonationId={selectedDonationId}
                onSelectDonation={(donationId) => {
                  setSelectedDonationId(donationId);
                  setSearchParams(
                    donationId
                      ? { tab: 'giving', donationId }
                      : { tab: 'giving' },
                    { replace: true }
                  );
                }}
                onScheduleDelivery={handleScheduleDelivery}
                onConfirmReceipt={handleConfirmReceipt}
                onDonationUpdated={(updated) =>
                  setDonations((prev) =>
                    prev.map((d) => (d.id === updated.id ? updated : d))
                  )
                }
              />
            )}

            {activeTab === 'profile' && (
              <DonorProfileSection
                user={user}
                onboardingProfile={onboardingState.profile}
                contributionsCount={donations.length}
                communitiesCount={activeCommunities.length}
                drivesCount={drives.length}
                isVerifyingSession={isAuthLoading}
                authError={authError}
                onVerifySession={refreshCurrentUser}
                onLogout={handleLogout}
              />
            )}
          </div>
        )}
      </main>

      <NewDonationModal
        isOpen={isNewDonationModalOpen}
        needs={needs}
        institutions={institutions}
        donorName={donorDisplayName}
        activeCommunities={activeCommunities}
        onClose={() => {
          setIsNewDonationModalOpen(false);
          if (searchParams.get('action')) {
            setSearchParams({}, { replace: true });
          }
        }}
        onSubmitDonation={handleSubmitDonation}
      />

      <footer className="relative z-10 border-t border-[#EBD4C6] bg-[#FCF4EE]/90 py-5 text-center text-xs text-[#8A6A5C]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <p>
            &copy; {new Date().getFullYear()} HRIDAYA — A Little From You. All
            rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
