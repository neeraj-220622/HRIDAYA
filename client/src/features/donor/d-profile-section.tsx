import { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sprout,
  User,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { HelpSupportPanel } from '../../components/common/HelpSupportPanel';
import type { AuthUser } from '../../types/auth';
import type { DonorOnboardingProfile } from './d-donor.types';

export interface DonorProfileSectionProps {
  user: AuthUser | null;
  onboardingProfile?: DonorOnboardingProfile;
  contributionsCount: number;
  communitiesCount: number;
  drivesCount: number;
  initialPanel?: string | null;
  isVerifyingSession: boolean;
  authError: string | null;
  onVerifySession: () => Promise<AuthUser | null>;
  onLogout: () => void;
}

export function DonorProfileSection({
  user,
  onboardingProfile,
  contributionsCount,
  communitiesCount,
  drivesCount,
  initialPanel,
  isVerifyingSession,
  authError,
  onVerifySession,
  onLogout,
}: DonorProfileSectionProps) {
  const [activePanel, setActivePanel] = useState<
    'none' | 'personal' | 'preferences' | 'security' | 'help' | 'verification'
  >(() =>
    initialPanel === 'help' ||
    initialPanel === 'preferences' ||
    initialPanel === 'security' ||
    initialPanel === 'personal' ||
    initialPanel === 'verification'
      ? initialPanel
      : 'none'
  );

  useEffect(() => {
    if (
      initialPanel === 'help' ||
      initialPanel === 'preferences' ||
      initialPanel === 'security' ||
      initialPanel === 'personal' ||
      initialPanel === 'verification'
    ) {
      setActivePanel(initialPanel);
    }
  }, [initialPanel]);
  const [notifyUpdates, setNotifyUpdates] = useState(true);
  const [notifyDrives, setNotifyDrives] = useState(true);
  const [sessionVerifiedMsg, setSessionVerifiedMsg] = useState<string | null>(
    null
  );

  const handleVerifySession = async () => {
    setSessionVerifiedMsg(null);
    const verified = await onVerifySession();
    if (verified) {
      setSessionVerifiedMsg('Active HRIDAYA session verified with server.');
    }
  };

  const togglePanel = (
    panel: 'personal' | 'preferences' | 'security' | 'help' | 'verification'
  ) => {
    setActivePanel((prev) => (prev === panel ? 'none' : panel));
  };

  return (
    <section aria-label="Donor profile" className="space-y-6">
      <div className="mx-auto max-w-2xl space-y-6 rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_4px_18px_rgba(80,40,20,0.08)] sm:p-8">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
            <User className="h-9 w-9" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-display text-2xl text-[#2B1A12] sm:text-3xl">
            {user?.name ?? 'Donor'}
          </h2>
          <p className="text-xs font-semibold tracking-wider text-[#B85F38]">
            {user?.role ?? 'DONOR'}
          </p>
          {user?.email && (
            <p className="mt-1 text-xs text-[#8A6A5C]">{user.email}</p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 text-center">
            <Calendar
              className="mx-auto h-5 w-5 text-[#B85F38]"
              aria-hidden="true"
            />
            <p className="mt-2 font-display text-xl text-[#2B1A12]">
              {contributionsCount}
            </p>
            <p className="text-[11px] font-medium text-[#8A6A5C]">
              Contributions
            </p>
          </div>
          <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 text-center">
            <Users
              className="mx-auto h-5 w-5 text-[#B85F38]"
              aria-hidden="true"
            />
            <p className="mt-2 font-display text-xl text-[#2B1A12]">
              {communitiesCount}
            </p>
            <p className="text-[11px] font-medium text-[#8A6A5C]">
              Communities
            </p>
          </div>
          <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 text-center">
            <Sprout
              className="mx-auto h-5 w-5 text-[#B85F38]"
              aria-hidden="true"
            />
            <p className="mt-2 font-display text-xl text-[#2B1A12]">
              {drivesCount}
            </p>
            <p className="text-[11px] font-medium text-[#8A6A5C]">Drives</p>
          </div>
        </div>

        <div className="divide-y divide-[#EBD4C6] overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]">
          <button
            type="button"
            onClick={() => togglePanel('personal')}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left text-sm font-semibold text-[#2B1A12] hover:bg-[#F6E8DF]/65"
          >
            <span className="inline-flex items-center gap-3">
              <User className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
              Personal Details
            </span>
            <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
          </button>

          {activePanel === 'personal' && (
            <div className="space-y-1.5 bg-[#F6E8DF]/65 px-5 py-3.5 text-xs text-[#3A2016]">
              <p>
                <strong>Name:</strong> {onboardingProfile?.name ?? user?.name ?? 'N/A'}
              </p>
              <p>
                <strong>Email:</strong> {user?.email ?? 'N/A'}
              </p>
              <p>
                <strong>Role:</strong> {user?.role ?? 'DONOR'}
              </p>
              {user?.role === 'COMMUNITY_REPRESENTATIVE' ? (
                <p className="pt-1 text-[#8A6A5C]">
                  Community Representative workspace — manage communities,
                  drives, and community-attributed contributions. Individual
                  donor Aadhaar onboarding is not required.
                </p>
              ) : (
                <>
                  {onboardingProfile ? (
                    <>
                      <p>
                        <strong>DOB:</strong> {onboardingProfile.dob}
                      </p>
                      <p>
                        <strong>Phone:</strong> {onboardingProfile.phone}
                      </p>
                      <p>
                        <strong>Aadhaar:</strong> {onboardingProfile.aadhaarMasked}
                      </p>
                      <p>
                        <strong>ID Document:</strong> {onboardingProfile.documentFileName} (
                        {onboardingProfile.documentFileSizeLabel})
                      </p>
                      <p>
                        <strong>Address:</strong> {onboardingProfile.address}
                      </p>
                    </>
                  ) : (
                    <p className="pt-1 text-[#8A6A5C]">
                      Onboarding details not yet submitted for this session.
                    </p>
                  )}
                  <div className="pt-2">
                    <Link
                      to="/donor/onboarding"
                      className="inline-flex items-center rounded-full border border-[#B85F38] bg-[#FCF4EE] px-3.5 py-1.5 text-[11px] font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9]"
                    >
                      {onboardingProfile
                        ? 'Update Onboarding Details'
                        : 'Complete Onboarding'}
                    </Link>
                  </div>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => togglePanel('preferences')}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left text-sm font-semibold text-[#2B1A12] hover:bg-[#F6E8DF]/65"
          >
            <span className="inline-flex items-center gap-3">
              <Bell className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
              Preferences &amp; Notifications
            </span>
            <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
          </button>

          {activePanel === 'preferences' && (
            <div className="space-y-2.5 bg-[#F6E8DF]/65 px-5 py-3.5 text-xs text-[#3A2016]">
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span>Contribution receipt &amp; pickup updates</span>
                <input
                  type="checkbox"
                  checked={notifyUpdates}
                  onChange={(e) => setNotifyUpdates(e.target.checked)}
                  className="h-4 w-4 accent-[#B85F38]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span>Community drive activity alerts</span>
                <input
                  type="checkbox"
                  checked={notifyDrives}
                  onChange={(e) => setNotifyDrives(e.target.checked)}
                  className="h-4 w-4 accent-[#B85F38]"
                />
              </label>
            </div>
          )}

          <button
            type="button"
            onClick={() => togglePanel('security')}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left text-sm font-semibold text-[#2B1A12] hover:bg-[#F6E8DF]/65"
          >
            <span className="inline-flex items-center gap-3">
              <ShieldCheck
                className="h-4 w-4 text-[#B85F38]"
                aria-hidden="true"
              />
              Security &amp; Session
            </span>
            <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
          </button>

          {activePanel === 'security' && (
            <div className="space-y-3 bg-[#F6E8DF]/65 px-5 py-4 text-xs text-[#3A2016]">
              <p className="text-[#8A6A5C]">
                Session tokens are kept strictly in React memory for safety.
              </p>
              <Button
                variant="secondary"
                icon={RefreshCw}
                iconPosition="left"
                disabled={isVerifyingSession}
                onClick={() => void handleVerifySession()}
                className="w-full"
              >
                {isVerifyingSession ? 'Verifying...' : 'Verify Live Session'}
              </Button>
              {sessionVerifiedMsg && (
                <p className="inline-flex items-center gap-1.5 font-semibold text-[#3A2016]">
                  <CheckCircle2
                    className="h-4 w-4 text-[#B85F38]"
                    aria-hidden="true"
                  />
                  {sessionVerifiedMsg}
                </p>
              )}
              {authError && (
                <p role="alert" className="font-medium text-[#A8382A]">
                  {authError}
                </p>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => togglePanel('help')}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left text-sm font-semibold text-[#2B1A12] hover:bg-[#F6E8DF]/65"
          >
            <span className="inline-flex items-center gap-3">
              <HelpCircle
                className="h-4 w-4 text-[#B85F38]"
                aria-hidden="true"
              />
              Help &amp; Support
            </span>
            <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
          </button>

          {activePanel === 'help' && (
            <div className="bg-[#F6E8DF]/65 px-5 py-4">
              <HelpSupportPanel
                role={
                  user?.role === 'COMMUNITY_REPRESENTATIVE'
                    ? 'COMMUNITY_REPRESENTATIVE'
                    : 'DONOR'
                }
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => togglePanel('verification')}
          className="flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3.5 text-left text-sm font-semibold text-[#2B1A12] hover:bg-[#F6E8DF]/65"
        >
          <span className="inline-flex items-center gap-3">
            <ShieldCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            Verify
          </span>
          <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
        </button>
        {activePanel === 'verification' && (
          <div className="space-y-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-5 py-4 text-xs text-[#3A2016]">
            <p>Open your verification workspace to view your existing application status and continue the verification process.</p>
            <Link to="/verification-partner" className="inline-flex rounded-full bg-[#3A2016] px-4 py-2 font-semibold text-white hover:bg-[#B85F38]">Open Verify</Link>
          </div>
        )}

        <Button
          variant="primary"
          icon={LogOut}
          iconPosition="left"
          onClick={onLogout}
          className="w-full"
        >
          Logout
        </Button>
      </div>
    </section>
  );
}
