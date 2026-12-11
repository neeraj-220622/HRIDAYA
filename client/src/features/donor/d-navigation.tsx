import {
  Compass,
  HandHeart,
  HeartHandshake,
  Home,
  Plus,
  User,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { NotificationBell } from '../../components/notifications/NotificationBell';
import type { AuthUser } from '../../types/auth';
import type { DonorWorkspaceTab } from './d-donor.types';

export interface DonorNavigationProps {
  activeTab: DonorWorkspaceTab;
  onTabChange: (tab: DonorWorkspaceTab) => void;
  onNewDonation: () => void;
  user: AuthUser | null;
}

const LEFT_TABS: ReadonlyArray<{
  id: Exclude<DonorWorkspaceTab, 'profile'>;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'explore', label: 'Explore', icon: Compass },
];

const RIGHT_TABS: ReadonlyArray<{
  id: Exclude<DonorWorkspaceTab, 'profile'>;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'community', label: 'Community', icon: Users },
  { id: 'giving', label: 'Giving', icon: HandHeart },
];

export function DonorNavigation({
  activeTab,
  onTabChange,
  onNewDonation,
  user,
}: DonorNavigationProps) {
  const isProfileActive = activeTab === 'profile';

  const renderDesktopTab = (tab: {
    id: Exclude<DonorWorkspaceTab, 'profile'>;
    label: string;
    icon: typeof Home;
  }) => {
    const Icon = tab.icon;
    const isActive = activeTab === tab.id;
    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => onTabChange(tab.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B68F] ${
          isActive
            ? 'bg-[#E9B68F] font-semibold text-[#3A2016] shadow-xs'
            : 'text-[#F2D9C9] hover:bg-[#FCF4EE]/12 hover:text-[#FCF4EE]'
        }`}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
        <span>{tab.label}</span>
      </button>
    );
  };

  const renderMobileTab = (tab: {
    id: Exclude<DonorWorkspaceTab, 'profile'>;
    label: string;
    icon: typeof Home;
  }) => {
    const Icon = tab.icon;
    const isActive = activeTab === tab.id;
    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => onTabChange(tab.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
          isActive
            ? 'bg-[#E9B68F] text-[#3A2016]'
            : 'text-[#F2D9C9]/90 hover:text-[#FCF4EE]'
        }`}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
        <span>{tab.label}</span>
      </button>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-transparent">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016] shadow-[0_2px_10px_rgba(80,40,20,0.12)]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-xl tracking-[0.06em] text-[#3A2016]">
                HRIDAYA
              </span>
              <span className="block text-[11px] font-medium text-[#8A6A5C]">
                A Little From You
              </span>
            </span>
          </Link>

          <nav
            aria-label="Donor workspace navigation"
            className="hidden items-center gap-1 rounded-full border border-[#2B1A12]/15 bg-[#3A2016]/95 px-2.5 py-1.5 shadow-[0_8px_24px_rgba(58,32,22,0.18)] backdrop-blur-md md:flex"
          >
            {LEFT_TABS.map(renderDesktopTab)}

            <button
              type="button"
              onClick={onNewDonation}
              aria-label="Make a new donation"
              title="Make a new donation"
              className="mx-1.5 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#B85F38] text-[#FCF4EE] ring-2 ring-[#E9B68F]/70 shadow-[0_4px_14px_rgba(184,95,56,0.45)] transition-transform hover:scale-105 hover:bg-[#E9B68F] hover:text-[#3A2016] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B68F]"
            >
              <Plus className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
            </button>

            {RIGHT_TABS.map(renderDesktopTab)}
          </nav>

          <div className="flex items-center gap-2.5">
            {user && <NotificationBell />}
            {user ? (
              <button
                type="button"
                onClick={() => onTabChange('profile')}
                aria-label="Open donor profile"
                aria-current={isProfileActive ? 'page' : undefined}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-2.5 py-1.5 shadow-[0_2px_10px_rgba(80,40,20,0.08)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] sm:px-3.5 ${
                  isProfileActive
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE]/90 text-[#2B1A12] backdrop-blur-sm hover:border-[#B85F38] hover:bg-[#F2D9C9]'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    isProfileActive
                      ? 'bg-[#E9B68F] text-[#3A2016]'
                      : 'bg-[#E9B68F] text-[#3A2016]'
                  }`}
                >
                  <User className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="hidden text-left sm:block">
                  <span className="block text-xs font-semibold leading-tight">
                    {user.name.split(' ')[0]}
                  </span>
                  <span
                    className={`block text-[10px] font-semibold tracking-wider ${
                      isProfileActive ? 'text-[#E9B68F]' : 'text-[#8A6A5C]'
                    }`}
                  >
                    Profile
                  </span>
                </span>
              </button>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#2B1A12] bg-[#3A2016]/95 px-2 py-1.5 text-[#FCF4EE] backdrop-blur-sm md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-1">
          {LEFT_TABS.map(renderMobileTab)}

          <div className="flex justify-center">
            <button
              type="button"
              onClick={onNewDonation}
              aria-label="Make a new donation"
              title="Make a new donation"
              className="-mt-4 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[#B85F38] text-[#FCF4EE] ring-4 ring-[#3A2016] shadow-[0_4px_14px_rgba(184,95,56,0.45)] transition-transform hover:scale-105 hover:bg-[#E9B68F] hover:text-[#3A2016]"
            >
              <Plus className="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
            </button>
          </div>

          {RIGHT_TABS.map(renderMobileTab)}
        </div>
      </nav>
    </>
  );
}
