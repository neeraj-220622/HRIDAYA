import { useEffect, useState } from 'react';
import { AlertCircle, Info, X } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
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
  getDonorApiErrorMessage,
  getDonorOnboardingState,
  joinCommunityApi,
  loadDonorWorkspaceSnapshot,
  scheduleDeliveryApi,
  scheduleDrivePickupApi,
  submitDonationApi,
  updateCommunityMemberApi,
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

  const [activeTab, setActiveTab] = useState<DonorWorkspaceTab>('home');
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
  const [isDemoData, setIsDemoData] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [selectedNeedId, setSelectedNeedId] = useState<string | null>(null);
  const [preselectedCommunityId, setPreselectedCommunityId] = useState<
    string | undefined
  >(undefined);
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(
    null
  );
  const [selectedDriveId, setSelectedDriveId] = useState<string | null>(null);
  const [selectedDonationId, setSelectedDonationId] = useState<string | null>(
    null
  );
  const [isNewDonationModalOpen, setIsNewDonationModalOpen] = useState(false);

  const donorDisplayName =
    onboardingState.profile?.name ?? user?.name ?? 'Donor';

  const handleLogout = () => {
    clearDonorOnboarding(user?.id);
    logout();
  };

  useEffect(() => {
    let active = true;

    async function load() {
      setIsLoadingData(true);
      setWorkspaceError(null);
      try {
        const snapshot = await loadDonorWorkspaceSnapshot(user?.id);
        if (!active) return;

        setOnboardingState(snapshot.onboarding);
        setNeeds(snapshot.needs);
        setInstitutions(snapshot.institutions);
        setCommunities(snapshot.communities);
        setDrives(snapshot.drives);
        setDonations(snapshot.donations);
        setOccasionRequests(snapshot.occasionRequests);
        setIsDemoData(snapshot.isDemoData);
      } catch (error: unknown) {
        if (!active) return;
        setWorkspaceError(
          getDonorApiErrorMessage(error, 'Unable to load donor workspace.')
        );
      } finally {
        if (active) {
          setIsLoadingData(false);
        }
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [user?.id]);

  if (!isLoadingData && user && !onboardingState.resolved && !workspaceError) {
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
    setSelectedNeedId(null);
    setSelectedCommunityId(null);
    setSelectedDriveId(null);
    setSelectedDonationId(null);
    setWorkspaceError(null);
    if (tab !== 'explore') {
      setPreselectedCommunityId(undefined);
    }
  };

  const handleNewDonationFromHeader = () => {
    setWorkspaceError(null);
    setIsNewDonationModalOpen(true);
  };

  const handleSubmitDonation = async (draft: SubmitDonationDraft) => {
    setWorkspaceError(null);
    try {
      const { donation, need } = await submitDonationApi(draft);
      setNeeds((prev) => prev.map((n) => (n.id === need.id ? need : n)));
      setDonations((prev) => [donation, ...prev]);

      if (draft.communityId) {
        const refreshed = await loadDonorWorkspaceSnapshot(user?.id);
        setCommunities(refreshed.communities);
      }

      setSelectedNeedId(null);
      setPreselectedCommunityId(undefined);
      setSelectedDonationId(donation.id);
      setActiveTab('giving');
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to submit donation.')
      );
    }
  };

  const handleScheduleDelivery = async (draft: DeliveryScheduleDraft) => {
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
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to schedule delivery.')
      );
    }
  };

  const handleConfirmReceipt = async (donationId: string) => {
    setWorkspaceError(null);
    try {
      const updated = await confirmReceiptApi(donationId);
      setDonations((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d))
      );
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to confirm receipt.')
      );
    }
  };

  const handleCreateCommunity = async (draft: CreateCommunityDraft) => {
    setWorkspaceError(null);
    try {
      const created = await createCommunityApi(draft);
      setCommunities((prev) => [created, ...prev]);
      setSelectedCommunityId(created.id);
    } catch (error: unknown) {
      setWorkspaceError(
        getDonorApiErrorMessage(error, 'Unable to create community.')
      );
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
    <div className="flex min-h-screen flex-col bg-[#F6E8DF] pb-16 text-[#2B1A12] md:pb-0">
      <DonorNavigation
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onNewDonation={handleNewDonationFromHeader}
        user={user}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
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

        {isDemoData && (
          <div
            role="note"
            className="flex items-start gap-2.5 rounded-2xl border border-[#B85F38]/35 bg-[#FCF4EE] px-4 py-3 text-xs leading-relaxed text-[#3A2016]"
          >
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
              aria-hidden="true"
            />
            <span>Preview mode active.</span>
          </div>
        )}

        {isLoadingData ? (
          <div
            role="status"
            className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-10 text-center text-sm font-medium text-[#8A6A5C]"
          >
            Loading donor workspace from MongoDB...
          </div>
        ) : occasionMode !== 'none' ? (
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
                urgentNeeds={needs}
                occasionRequests={occasionRequests}
                onDonateToNeed={() => handleTabChange('explore')}
                onStartSpecialOccasion={() => setOccasionMode('wizard')}
                onOpenMyGiving={() => handleTabChange('giving')}
                onOpenMyCommunity={() => handleTabChange('community')}
                onSelectNeed={(need) => {
                  setSelectedNeedId(need.id);
                  setActiveTab('explore');
                }}
                onViewOccasionRequests={() => setOccasionMode('tracking')}
              />
            )}

            {activeTab === 'explore' && (
              <NeedsBrowser
                needs={needs}
                isDemoData={isDemoData}
                donorName={donorDisplayName}
                activeCommunities={activeCommunities}
                selectedNeed={selectedNeed}
                initialCommunityId={preselectedCommunityId}
                onSelectNeed={(need) => setSelectedNeedId(need ? need.id : null)}
                onSubmitDonation={(draft) => void handleSubmitDonation(draft)}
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
                  communityDonations={donations.filter(
                    (d) =>
                      d.contributionType === 'COMMUNITY' &&
                      d.communityId === selectedCommunity.id
                  )}
                  onBack={() => setSelectedCommunityId(null)}
                  onJoinRequest={(id) => void handleJoinCommunity(id)}
                  onUpdateMemberStatus={(cid, mid, status) =>
                    void handleUpdateMemberStatus(cid, mid, status)
                  }
                  onContributeForCommunity={(communityId) => {
                    setPreselectedCommunityId(communityId);
                    setSelectedCommunityId(null);
                    setSelectedNeedId(needs[0]?.id ?? null);
                    setActiveTab('explore');
                  }}
                />
              ) : (
                <CommunitiesSection
                  communities={communities}
                  drives={drives}
                  institutions={institutions}
                  onCreateCommunity={(draft) =>
                    void handleCreateCommunity(draft)
                  }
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
                onSelectDonation={setSelectedDonationId}
                onScheduleDelivery={(draft) => void handleScheduleDelivery(draft)}
                onMarkReceivedPreview={(id) => void handleConfirmReceipt(id)}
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
        donorName={donorDisplayName}
        activeCommunities={activeCommunities}
        onClose={() => setIsNewDonationModalOpen(false)}
        onSubmitDonation={(draft) => void handleSubmitDonation(draft)}
      />

      <footer className="border-t border-[#EBD4C6] bg-[#FCF4EE] py-5 text-center text-xs text-[#8A6A5C]">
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
