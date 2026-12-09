import {
  ClipboardList,
  Clock,
  Gift,
  Home,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { INSTITUTION_ROUTES } from './i-institution.routes';

export type InstitutionNavSectionId =
  | 'home'
  | 'requests'
  | 'donations'
  | 'history'
  | 'profile';

export interface InstitutionNavItem {
  id: Exclude<InstitutionNavSectionId, 'profile'>;
  label: string;
  to: string;
  icon: LucideIcon;
  matches: (pathname: string) => boolean;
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
    matches: (pathname) =>
      pathname === INSTITUTION_ROUTES.REQUESTS ||
      (pathname.startsWith('/institution/requests/') &&
        pathname !== INSTITUTION_ROUTES.REQUEST_NEW),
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
];

export interface InstitutionNavControlProps {
  activeSection?: InstitutionNavSectionId;
  onSelectSection?: (section: InstitutionNavSectionId) => void;
  onPreviewCreateAction?: () => void;
}

export function InstitutionDesktopNav({
  activeSection,
  onSelectSection,
  onPreviewCreateAction,
}: InstitutionNavControlProps = {}) {
  const { pathname } = useLocation();
  const leftItems = INSTITUTION_NAV_ITEMS.slice(0, 2);
  const rightItems = INSTITUTION_NAV_ITEMS.slice(2);
  const isCreateActive = pathname === INSTITUTION_ROUTES.REQUEST_NEW;

  const renderNavItem = (item: InstitutionNavItem) => {
    const Icon = item.icon;
    const active =
      activeSection !== undefined
        ? activeSection === item.id
        : item.matches(pathname);
    const className = `inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B68F] ${
      active
        ? 'bg-[#E9B68F] text-[#3A2016] shadow-[0_2px_10px_rgba(233,182,143,0.28)]'
        : 'text-[#FCF4EE] hover:bg-white/10 hover:text-[#FCF4EE]'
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
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{item.label}</span>
      </Link>
    );
  };

  const createButtonClass = `mx-1.5 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#B85F38] text-white ring-2 shadow-[0_4px_14px_rgba(184,95,56,0.45)] transition-all duration-150 hover:scale-105 hover:bg-[#C26A3F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCF4EE] ${
    isCreateActive ? 'ring-[#E9B68F]' : 'ring-[#E9B68F]/70'
  }`;

  return (
    <nav
      aria-label="Institution operational navigation"
      className="hidden items-center gap-1 rounded-full bg-[#3A2016] px-2 py-1.5 shadow-[0_6px_22px_rgba(58,32,22,0.18)] lg:flex"
    >
      {leftItems.map(renderNavItem)}

      {onSelectSection ? (
        <button
          type="button"
          onClick={() => onPreviewCreateAction?.()}
          aria-label="Create Request"
          title="Create Request"
          className={createButtonClass}
        >
          <Plus className="h-5 w-5 text-white" strokeWidth={2.5} aria-hidden="true" />
        </button>
      ) : (
        <Link
          to={INSTITUTION_ROUTES.REQUEST_NEW}
          aria-label="Create Request"
          title="Create Request"
          aria-current={isCreateActive ? 'page' : undefined}
          className={createButtonClass}
        >
          <Plus className="h-5 w-5 text-white" strokeWidth={2.5} aria-hidden="true" />
        </Link>
      )}

      {rightItems.map(renderNavItem)}
    </nav>
  );
}

export function InstitutionMobileBottomNav({
  activeSection,
  onSelectSection,
  onPreviewCreateAction,
}: InstitutionNavControlProps = {}) {
  const { pathname } = useLocation();
  const leftItems = INSTITUTION_NAV_ITEMS.slice(0, 2);
  const rightItems = INSTITUTION_NAV_ITEMS.slice(2);
  const isCreateActive = pathname === INSTITUTION_ROUTES.REQUEST_NEW;

  const renderMobileItem = (item: InstitutionNavItem) => {
    const Icon = item.icon;
    const active =
      activeSection !== undefined
        ? activeSection === item.id
        : item.matches(pathname);
    const className =
      'flex min-h-[62px] w-full cursor-pointer items-center justify-center px-1 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E9B68F]';

    const content = (
      <span
        className={`flex w-full max-w-[74px] flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
          active
            ? 'bg-[#E9B68F] text-[#3A2016] shadow-xs'
            : 'text-[#FCF4EE] hover:bg-white/10'
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate leading-none">{item.label}</span>
      </span>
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
  };

  const mobileCreateButtonClass = `flex h-[52px] w-[52px] cursor-pointer items-center justify-center rounded-full bg-[#B85F38] text-white shadow-[0_4px_16px_rgba(184,95,56,0.45)] ring-2 transition-transform hover:scale-105 hover:bg-[#C26A3F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCF4EE] ${
    isCreateActive ? 'ring-[#FCF4EE]' : 'ring-[#E9B68F]/75'
  }`;

  return (
    <nav
      aria-label="Institution mobile navigation"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      className="fixed inset-x-0 bottom-0 z-40 w-full border-t border-[#5A3526]/70 bg-[#3A2016] shadow-[0_-6px_24px_rgba(43,26,18,0.28)] lg:hidden"
    >
      <div className="grid grid-cols-5 items-center px-1">
        {leftItems.map(renderMobileItem)}

        <div className="flex items-center justify-center py-1">
          {onSelectSection ? (
            <button
              type="button"
              onClick={() => onPreviewCreateAction?.()}
              aria-label="Create Request"
              className={mobileCreateButtonClass}
            >
              <Plus className="h-6 w-6 text-white" strokeWidth={2.5} aria-hidden="true" />
            </button>
          ) : (
            <Link
              to={INSTITUTION_ROUTES.REQUEST_NEW}
              aria-label="Create Request"
              aria-current={isCreateActive ? 'page' : undefined}
              className={mobileCreateButtonClass}
            >
              <Plus className="h-6 w-6 text-white" strokeWidth={2.5} aria-hidden="true" />
            </Link>
          )}
        </div>

        {rightItems.map(renderMobileItem)}
      </div>
    </nav>
  );
}
