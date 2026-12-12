import { MapPin, Package, Search, Utensils, Wheat } from 'lucide-react';
import type {
  FoodCategory,
  InstitutionCategory,
  RequestSearchFilters,
  UrgencyLevel,
} from '../types/r-types';
import { Button } from '../../../components/common/Button';

export interface SearchFiltersProps {
  value: RequestSearchFilters;
  resultCount: number;
  onChange: (next: RequestSearchFilters) => void;
  onClearAll: () => void;
  onApply: () => void;
}

const RADIUS_OPTIONS: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'Within 5 km', value: '5' },
  { label: 'Within 10 km', value: '10' },
  { label: 'Within 25 km', value: '25' },
  { label: 'Any distance', value: '' },
];

const INSTITUTION_OPTIONS: ReadonlyArray<{
  value: InstitutionCategory;
  label: string;
}> = [
  { value: 'ORPHANAGE', label: 'Child Care / Orphanage' },
  { value: 'OLD_AGE_HOME', label: 'Old Age Home' },
];

const FOOD_CATEGORY_OPTIONS: ReadonlyArray<{
  value: FoodCategory;
  label: string;
  icon: typeof Utensils;
}> = [
  { value: 'COOKED_MEALS', label: 'Cooked Meals', icon: Utensils },
  { value: 'PACKED_FOOD', label: 'Packed Food', icon: Package },
  { value: 'RAW_INGREDIENTS', label: 'Raw Ingredients', icon: Wheat },
];

const URGENCY_OPTIONS: ReadonlyArray<{ value: UrgencyLevel; label: string }> = [
  { value: 'HIGH', label: 'High Urgency' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'LOW', label: 'Low' },
];

function toggleItem<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

export function RestaurantSearchFilters({
  value,
  resultCount,
  onChange,
  onClearAll,
  onApply,
}: SearchFiltersProps) {
  return (
    <div className="space-y-6">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={value.query}
          onChange={(e) => onChange({ ...value, query: e.target.value })}
          placeholder="Search institution or food (e.g., meals)"
          aria-label="Search institution or food"
          className="h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] pl-11 pr-4 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/75 focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
        />
      </div>

      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg text-[#2B1A12]">Filters</h2>
        <button
          type="button"
          onClick={onClearAll}
          className="text-xs font-semibold text-[#B85F38] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
        >
          Clear All
        </button>
      </div>

      <section className="space-y-2">
        <label
          htmlFor="r-radius-select"
          className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
        >
          Location
        </label>
        <div className="relative">
          <MapPin
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B85F38]"
            aria-hidden="true"
          />
          <select
            id="r-radius-select"
            value={value.maxDistanceKm === null ? '' : String(value.maxDistanceKm)}
            onChange={(e) =>
              onChange({
                ...value,
                maxDistanceKm: e.target.value ? Number(e.target.value) : null,
              })
            }
            className="h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] pl-10 pr-4 text-sm font-medium text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
          >
            {RADIUS_OPTIONS.map((opt) => (
              <option key={opt.label} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="space-y-2.5">
        <p className="text-xs font-semibold tracking-wide text-[#8A6A5C]">
          Institution Type
        </p>
        <div className="space-y-2">
          {INSTITUTION_OPTIONS.map((opt) => {
            const checked = value.institutionTypes.includes(opt.value);
            return (
              <label
                key={opt.value}
                className="flex cursor-pointer items-center gap-3 rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3 text-sm font-medium text-[#2B1A12] transition-colors hover:bg-[#F2D9C9]/45"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    onChange({
                      ...value,
                      institutionTypes: toggleItem(value.institutionTypes, opt.value),
                    })
                  }
                  className="h-4 w-4 rounded accent-[#3A2016]"
                />
                <span>{opt.label}</span>
              </label>
            );
          })}
        </div>
      </section>

      <section className="space-y-2.5">
        <p className="text-xs font-semibold tracking-wide text-[#8A6A5C]">
          Food Category
        </p>
        <div className="grid grid-cols-3 gap-2.5">
          {FOOD_CATEGORY_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = value.foodCategories.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  onChange({
                    ...value,
                    foodCategories: toggleItem(value.foodCategories, opt.value),
                  })
                }
                className={`flex flex-col items-center justify-center gap-2 rounded-[16px] border p-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                  selected
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#2B1A12] hover:bg-[#F2D9C9]/50'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-xs font-semibold leading-tight">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2.5">
        <p className="text-xs font-semibold tracking-wide text-[#8A6A5C]">Urgency</p>
        <div className="flex flex-wrap gap-2.5">
          {URGENCY_OPTIONS.map((opt) => {
            const checked = value.urgencies.includes(opt.value);
            return (
              <label
                key={opt.value}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                  checked
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#2B1A12] hover:bg-[#F2D9C9]/50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    onChange({
                      ...value,
                      urgencies: toggleItem(value.urgencies, opt.value),
                    })
                  }
                  className="sr-only"
                />
                <span>{opt.label}</span>
              </label>
            );
          })}
        </div>
      </section>

      <Button type="button" variant="primary" onClick={onApply} className="w-full">
        Apply Filters ({resultCount} {resultCount === 1 ? 'Result' : 'Results'})
      </Button>
    </div>
  );
}
