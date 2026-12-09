import {
  Compass,
  History,
  Home,
  PackageCheck,
  Plus,
  User,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useRestaurant } from '../data/r-restaurant-context';

export type RestaurantNavSection =
  | 'home'
  | 'explore'
  | 'donations'
  | 'history'
  | 'updates'
  | 'profile';

export function RestaurantMobileBottomNav({
  activeSection,
}: {
  activeSection: RestaurantNavSection;
}) {
  const navigate = useNavigate();
  const { basePath, requests } = useRestaurant();
  const quickDonateTarget = requests[0]
    ? `${basePath}/donate/${requests[0].id}`
    : `${basePath}/explore`;

  const leftItems: ReadonlyArray<{
    id: RestaurantNavSection;
    label: string;
    to: string;
    icon: typeof Home;
  }> = [
    { id: 'home', label: 'Home', to: basePath, icon: Home },
    { id: 'explore', label: 'Explore', to: `${basePath}/explore`, icon: Compass },
  ];

  const rightItems: ReadonlyArray<{
    id: RestaurantNavSection;
    label: string;
    to: string;
    icon: typeof Home;
  }> = [
    { id: 'donations', label: 'Donations', to: `${basePath}/donations`, icon: PackageCheck },
    { id: 'profile', label: 'Profile', to: `${basePath}/profile`, icon: User },
  ];

  return (
    <nav
      aria-label="Restaurant mobile navigation"
      className="r-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-[#EBD4C6] bg-[#FCF4EE]/95 backdrop-blur-sm lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5 items-center px-2 pt-1.5">
        {leftItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <li key={item.id}>
              <NavLink
                to={item.to}
                end={item.id === 'home'}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                  isActive
                    ? 'text-[#B85F38]'
                    : 'text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            </li>
          );
        })}

        <li className="flex justify-center">
          <button
            type="button"
            aria-label="Donate surplus food"
            onClick={() => navigate(quickDonateTarget)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#B85F38] text-[#FCF4EE] shadow-[0_6px_16px_rgba(184,95,56,0.35)] transition-colors hover:bg-[#3A2016] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
          </button>
        </li>

        {rightItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <li key={item.id}>
              <NavLink
                to={item.to}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                  isActive
                    ? 'text-[#B85F38]'
                    : 'text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function RestaurantDesktopPillNav({
  activeSection,
}: {
  activeSection: RestaurantNavSection;
}) {
  const navigate = useNavigate();
  const { basePath, requests } = useRestaurant();
  const quickDonateTarget = requests[0]
    ? `${basePath}/donate/${requests[0].id}`
    : `${basePath}/explore`;

  const renderPill = (
    id: RestaurantNavSection,
    label: string,
    to: string,
    Icon: typeof Home,
    end = false
  ) => {
    const isActive =
      activeSection === id || (id === 'history' && activeSection === 'updates');

    return (
      <NavLink
        key={id}
        to={to}
        end={end}
        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B68F] ${
          isActive
            ? 'bg-[#E9B68F] text-[#3A2016]'
            : 'text-[#FCF4EE]/85 hover:bg-[#FCF4EE]/10 hover:text-[#FCF4EE]'
        }`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </NavLink>
    );
  };

  return (
    <nav
      aria-label="Restaurant navigation"
      className="hidden items-center gap-1 rounded-full bg-[#3A2016] p-1.5 shadow-[0_8px_22px_rgba(58,32,22,0.18)] lg:inline-flex"
    >
      {renderPill('home', 'Home', basePath, Home, true)}
      {renderPill('explore', 'Explore Requests', `${basePath}/explore`, Compass)}

      <button
        type="button"
        aria-label="Donate surplus food"
        onClick={() => navigate(quickDonateTarget)}
        className="mx-1 flex h-9 w-9 items-center justify-center rounded-full bg-[#B85F38] text-[#FCF4EE] shadow-sm transition-transform hover:scale-105 hover:bg-[#c86a42] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B68F]"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>

      {renderPill('donations', 'Donations', `${basePath}/donations`, PackageCheck)}
      {renderPill('history', 'History', `${basePath}/history`, History)}
    </nav>
  );
}
