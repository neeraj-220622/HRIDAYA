import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RestaurantSearchFilters } from '../components/r-search-filters';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantSectionCard } from '../components/r-ui';
import { useRestaurant } from '../data/r-restaurant-context';
import type { RequestSearchFilters } from '../types/r-types';

const EMPTY_FILTERS: RequestSearchFilters = {
  query: '',
  maxDistanceKm: null,
  institutionTypes: [],
  foodCategories: [],
  urgencies: [],
};

export function RestaurantSearchRequestsPage() {
  const navigate = useNavigate();
  const { basePath, filters, setFilters, filterRequests } = useRestaurant();
  const [draftFilters, setDraftFilters] = useState<RequestSearchFilters>(filters);

  const previewCount = filterRequests(draftFilters).length;

  const handleClearAll = () => {
    setDraftFilters(EMPTY_FILTERS);
  };

  const handleApply = () => {
    setFilters(draftFilters);
    navigate(`${basePath}/explore`);
  };

  return (
    <RestaurantShell
      activeSection="explore"
      title="Search & Filter Requests"
      subtitle="Refine open institution requests by distance, food category, and urgency."
      backTo={`${basePath}/explore`}
    >
      <RestaurantSectionCard className="mx-auto max-w-2xl">
        <RestaurantSearchFilters
          value={draftFilters}
          resultCount={previewCount}
          onChange={setDraftFilters}
          onClearAll={handleClearAll}
          onApply={handleApply}
        />
      </RestaurantSectionCard>
    </RestaurantShell>
  );
}
