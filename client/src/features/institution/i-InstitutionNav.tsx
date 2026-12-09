import {
  ClipboardList,
  Clock,
  Gift,
  Home,
  UserCircle2,
  type LucideIcon,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { INSTITUTION_ROUTES } from './i-institution.routes';

export type InstitutionNavSectionId = 'home' | 'requests' | 'donations' | 'history' | 'profile';

export interface InstitutionNavItem {
  id: InstitutionNavSectionId;
  label: string;
  to: string;
  icon: LucideIcon;
  matches: (pathname: string) => boolean;
}

export interface InstitutionNavControlProps {
  activeSection?: InstitutionNavSectionId;
  onSelectSection?: (section: InstitutionNavSectionId) => void;
}

export const INSTITUTION_NAV_ITEMS: ReadonlyArray<InstitutionNavItem> = [
  {
    id: 'home',
    label: 'Home',
    to: INSTITUTION_ROUTES.DASHBOARD,
    icon: Home,
    matches: (pathname) => pathname === INSTITUTION_ROUTES.DASHBOARD,
  },
  {
    id: 'requests',
    label: 'Requests',
    to: INSTITUTION_ROUTES.REQUESTS,
    icon: ClipboardList,
    matches: (pathname) => pathname.startsWith('/institution/requests'),
  },
  {
    id: 'donations',
    label: 'Donations',
    to: INSTITUTION_ROUTES.DONATIONS,
    icon: Gift,
    matches: (pathname) =>
      pathname.startsWith('/institution/donations') ||
      pathname.startsWith('/institution/offers'),
  },
  {
    id: 'history',
    label: 'History',
    to: INSTITUTION_ROUTES.HISTORY,
    icon: Clock,
    matches: (pathname) => pathname === INSTITUTION_ROUTES.HISTORY,
  },
  {
    id: 'profile',
    label: 'Profile',
    to: INSTITUTION_ROUTES.PROFILE,
    icon: UserCircle2,
    matches: (pathname) => pathname === INSTITUTION_ROUTES.PROFILE,
  },
];

export function InstitutionDesktopNav({
  activeSection,
  onSelectSection,
}: InstitutionNavControlProps = {}) {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Institution operational navigation"
      className="hidden items-center gap-1 md:flex"
    >
      {INSTITUTION_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active =
          activeSection !== undefined
            ? activeSection === item.id
            : item.matches(pathname);
        const className = `inline-flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] lg:px-4 lg:text-sm ${
          active
            ? 'bg-[#3A2016] text-[#FCF4EE] shadow-xs'
            : 'text-[#8A6A5C] hover:bg-[#F2D9C9]/70 hover:text-[#3A2016]'
        }`;

        if (onSelectSection) {
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={active ? 'page' : undefined}
              className={className}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        }

        return (
          <Link
            key={item.id}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className={className}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function InstitutionMobileBottomNav({
  activeSection,
  onSelectSection,
}: InstitutionNavControlProps = {}) {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Institution mobile navigation"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      className="fixed inset-x-0 bottom-0 z-40 w-full border-t border-[#EBD4C6] bg-[#FCF4EE]/98 shadow-[0_-4px_20px_rgba(58,32,22,0.08)] backdrop-blur-md md:hidden"
    >
      <div className="grid grid-cols-5">
        {INSTITUTION_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            activeSection !== undefined
              ? activeSection === item.id
              : item.matches(pathname);
          const className = `flex min-h-[60px] w-full cursor-pointer flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#B85F38] ${
            active
              ? 'text-[#B85F38]'
              : 'text-[#8A6A5C] hover:text-[#3A2016]'
          }`;

          const content = (
            <>
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  active ? 'bg-[#F2D9C9]' : ''
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="truncate leading-none">{item.label}</span>
            </>
          );

          if (onSelectSection) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={className}
              >
                {content}
              </button>
            );
          }

          return (
            <Link
              key={item.id}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={className}
            >
              {content}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
