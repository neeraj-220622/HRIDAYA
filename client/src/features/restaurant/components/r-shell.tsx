import type { ReactNode } from 'react';
import { ArrowLeft, HeartHandshake } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AICompanion } from '../../../components/chatbot/AICompanion';
import { InteractiveBubbleField } from '../../../components/common/InteractiveBubbleField';
import { NotificationBell } from '../../../components/notifications/NotificationBell';
import { useRestaurant } from '../data/r-restaurant-context';
import {
  RestaurantDesktopPillNav,
  RestaurantMobileBottomNav,
  type RestaurantNavSection,
} from './r-bottom-navigation';

export interface RestaurantShellProps {
  activeSection: RestaurantNavSection;
  title?: string;
  subtitle?: string;
  backTo?: string;
  showBrandHeader?: boolean;
  headerRight?: ReactNode;
  children: ReactNode;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'HR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function RestaurantShell({
  activeSection,
  title,
  subtitle,
  backTo,
  showBrandHeader = false,
  headerRight,
  children,
}: RestaurantShellProps) {
  const navigate = useNavigate();
  const { basePath, restaurantName } = useRestaurant();
  const initials = getInitials(restaurantName);

  const handleBack = () => {
    if (backTo) {
      navigate(backTo);
      return;
    }
    navigate(-1);
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#F6E8DF] text-[#2B1A12]">
      <InteractiveBubbleField />

      {/* Institution-matched Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#EBD4C6] bg-[#FCF4EE]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1260px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            to={basePath}
            className="flex shrink-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E9B68F] text-[#3A2016]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-lg leading-tight tracking-[0.06em] text-[#3A2016]">
                HRIDAYA
              </span>
              <span className="block text-[11px] font-medium text-[#8A6A5C]">
                A Little From You
              </span>
            </span>
          </Link>

          <RestaurantDesktopPillNav activeSection={activeSection} />

          <div className="flex shrink-0 items-center gap-2">
            <NotificationBell />
            <Link
              to={`${basePath}/profile`}
              className="flex items-center gap-2.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] py-1 pl-1.5 pr-3.5 transition-colors hover:bg-[#F6E8DF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#3A2016] text-xs font-bold text-[#FCF4EE]">
                {initials}
              </span>
              <span className="hidden min-w-0 text-left sm:block">
                <span className="block max-w-[140px] truncate text-xs font-bold leading-tight text-[#2B1A12]">
                  {restaurantName}
                </span>
                <span className="block text-[10px] font-medium leading-tight text-[#8A6A5C]">
                  Partner Profile
                </span>
              </span>
            </Link>

          </div>
        </div>
      </header>

      <main className="r-shell-main relative z-10 mx-auto w-full max-w-[1220px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
        {!showBrandHeader && (title || backTo || headerRight) && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={handleBack}
                aria-label="Go back"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] shadow-sm transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="min-w-0">
                {title && (
                  <h1 className="truncate font-display text-2xl text-[#2B1A12] sm:text-3xl">
                    {title}
                  </h1>
                )}
                {subtitle && (
                  <p className="mt-0.5 text-xs text-[#8A6A5C] sm:text-sm">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            {headerRight && <div className="shrink-0">{headerRight}</div>}
          </div>
        )}

        {children}
      </main>

      <RestaurantMobileBottomNav activeSection={activeSection} />

      <AICompanion />
    </div>
  );
}
