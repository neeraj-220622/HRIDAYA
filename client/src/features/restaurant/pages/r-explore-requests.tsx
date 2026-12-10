import { Compass, Search, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RestaurantRequestCard } from '../components/r-request-card';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantEmptyState, RestaurantSectionCard } from '../components/r-ui';
import { useRestaurant } from '../data/r-restaurant-context';
import type { ExploreQuickFilter } from '../types/r-types';

const QUICK_FILTERS: ReadonlyArray<{ id: ExploreQuickFilter; label: string }> = [
  { id: 'NEARBY', label: 'Nearby' },
  { id: 'URGENT', label: 'Urgent' },
  { id: 'DATE', label: 'Date' },
];

export function RestaurantExploreRequestsPage() {
  const {
    basePath,
    isPreviewMode,
    quickFilter,
    setQuickFilter,
    filters,
    resetFilters,
    filterRequests,
  } = useRestaurant();

  const visibleRequests = filterRequests();

  const hasCustomFilters =
    Boolean(filters.query.trim()) ||
    filters.maxDistanceKm !== null ||
    filters.institutionTypes.length > 0 ||
    filters.foodCategories.length > 0 ||
    filters.urgencies.length > 0;

  return (
    <RestaurantShell
      activeSection="explore"
      title="Explore Food Requests"
      subtitle={
        isPreviewMode
          ? 'Sample requirements from verified institutions (demo data).'
          : 'Verified institutions seeking food contributions.'
      }
      backTo={basePath}
      headerRight={
        <Link
          to={`${basePath}/search`}
          className="inline-flex items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] shadow-sm transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Search &amp; Filters</span>
        </Link>
      }
    >
      <div className="space-y-5">
        <RestaurantSectionCard className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="r-no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
              {QUICK_FILTERS.map((item) => {
                const active = quickFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setQuickFilter(item.id)}
                    className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                      active
                        ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                        : 'border-[#EBD4C6] bg-[#F6E8DF]/70 text-[#2B1A12] hover:bg-[#F2D9C9]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <Link
              to={`${basePath}/search`}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                hasCustomFilters
                  ? 'border-[#B85F38] bg-[#E9B68F]/45 text-[#3A2016]'
                  : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] hover:bg-[#F2D9C9]/60'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filters</span>
            </Link>
          </div>

          {hasCustomFilters && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6] pt-3 text-xs">
              <span className="text-[#8A6A5C]">
                Showing{' '}
                <strong className="text-[#2B1A12]">{visibleRequests.length}</strong>{' '}
                filtered request{visibleRequests.length === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="font-semibold text-[#B85F38] hover:underline"
              >
                Clear filters
              </button>
            </div>
          )}
        </RestaurantSectionCard>

        {visibleRequests.length === 0 ? (
          <RestaurantEmptyState
            icon={Compass}
            title="No matching food requests"
            description="Adjust your search radius, institution type, or food category filters."
            action={
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
              >
                Reset All Filters
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {visibleRequests.map((req) => (
              <RestaurantRequestCard key={req.id} request={req} />
            ))}
          </div>
        )}
      </div>
    </RestaurantShell>
  );
}
