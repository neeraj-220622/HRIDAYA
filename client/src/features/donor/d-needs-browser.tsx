import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Building2,
  Flame,
  Layers,
  MapPin,
  PackageOpen,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { CardRefreshButton } from '../../components/common/CardRefreshButton';
import { formatDonorDistance } from './d-donor.service';
import type {
  DonorCommunityPreview,
  DonorNeedPreview,
  NeedUrgency,
  SubmitDonationDraft,
} from './d-donor.types';
import { NeedDetailPanel } from './d-need-detail-panel';
import { NearbyInstitutionsBrowser } from './d-nearby-institutions';
import { DonorLocationControl, type DonorLocationStatus } from './d-location-control';
import { UrgencyBadge } from './d-status-badge';

type ExploreViewMode = 'needs' | 'nearby';

type InstitutionScopeFilter =
  | 'ALL'
  | 'ORPHANAGE'
  | 'OLD_AGE_HOME';

export interface NeedsBrowserProps {
  initialView?: ExploreViewMode;
  needs: DonorNeedPreview[];
  donorName: string;
  donorLocation?: { latitude: number; longitude: number } | null;
  activeCommunities: DonorCommunityPreview[];
  selectedNeed: DonorNeedPreview | null;
  initialCommunityId?: string;
  onSelectNeed: (need: DonorNeedPreview | null) => void;
  onRefreshNeed?: (needId: string) => Promise<void>;
  onRequestLocation?: () => Promise<void>;
  locationStatus: DonorLocationStatus;
  locationError?: string | null;
  onSubmitDonation: (draft: SubmitDonationDraft) => Promise<boolean>;
}

const URGENCY_ORDER: Record<NeedUrgency, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

export function NeedsBrowser({
  initialView = 'needs',
  needs,
  donorName,
  donorLocation,
  activeCommunities,
  selectedNeed,
  initialCommunityId,
  onSelectNeed,
  onRefreshNeed,
  onRequestLocation,
  locationStatus,
  locationError,
  onSubmitDonation,
}: NeedsBrowserProps) {
  const [exploreView, setExploreView] = useState<ExploreViewMode>(initialView);

  useEffect(() => setExploreView(initialView), [initialView]);
  const [searchTerm, setSearchTerm] = useState('');
  const [institutionScope, setInstitutionScope] =
    useState<InstitutionScopeFilter>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedUrgency, setSelectedUrgency] = useState<'ALL' | NeedUrgency>(
    'ALL'
  );

  const categories = useMemo(() => {
    const unique = Array.from(new Set(needs.map((item) => item.category)));
    return ['ALL', ...unique];
  }, [needs]);

  const filteredNeeds = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return needs
      .filter((need) => {
        if (
          institutionScope === 'ORPHANAGE' &&
          need.institutionType !== 'ORPHANAGE'
        ) {
          return false;
        }
        if (
          institutionScope === 'OLD_AGE_HOME' &&
          need.institutionType !== 'OLD_AGE_HOME'
        ) {
          return false;
        }
        if (selectedCategory !== 'ALL' && need.category !== selectedCategory) {
          return false;
        }
        if (selectedUrgency !== 'ALL' && need.urgency !== selectedUrgency) {
          return false;
        }
        if (!query) return true;
        return (
          need.title.toLowerCase().includes(query) ||
          need.institutionName.toLowerCase().includes(query) ||
          need.city.toLowerCase().includes(query) ||
          need.area.toLowerCase().includes(query) ||
          need.category.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency]);
  }, [needs, searchTerm, institutionScope, selectedCategory, selectedUrgency]);

  const spotlightNeed =
    filteredNeeds.find((n) => n.remainingQuantity > 0) ?? filteredNeeds[0] ?? null;

  return (
    <section aria-label="Explore institutional needs" className="space-y-6">
      <div
        role="tablist"
        aria-label="Explore view mode"
        className="inline-flex rounded-full border border-[#EBD4C6] bg-[#FCF4EE] p-1 shadow-[0_2px_8px_rgba(80,40,20,0.05)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={exploreView === 'needs'}
          onClick={() => setExploreView('needs')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
            exploreView === 'needs'
              ? 'bg-[#3A2016] text-[#FCF4EE]'
              : 'text-[#6F5044] hover:text-[#2B1A12]'
          }`}
        >
          <PackageOpen className="h-3.5 w-3.5" aria-hidden="true" />
          All Verified Needs
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={exploreView === 'nearby'}
          onClick={() => setExploreView('nearby')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
            exploreView === 'nearby'
              ? 'bg-[#3A2016] text-[#FCF4EE]'
              : 'text-[#6F5044] hover:text-[#2B1A12]'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
          Nearby Institutions
        </button>
      </div>

      {exploreView === 'nearby' ? (
        <NearbyInstitutionsBrowser
          donorLocation={donorLocation}
          onSelectNeed={(need) => onSelectNeed(need)}
          onRequestLocation={onRequestLocation}
          locationStatus={locationStatus}
          locationError={locationError}
        />
      ) : (
        <ExploreWorkspaceContent
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          institutionScope={institutionScope}
          onScopeChange={setInstitutionScope}
          categories={categories}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          selectedUrgency={selectedUrgency}
          onUrgencyChange={setSelectedUrgency}
          filteredNeeds={filteredNeeds}
          spotlightNeed={spotlightNeed}
          activeNeed={selectedNeed}
          donorName={donorName}
          onSelectNeed={onSelectNeed}
          onRefreshNeed={onRefreshNeed}
          onRequestLocation={onRequestLocation}
          locationStatus={locationStatus}
          locationError={locationError}
        />
      )}

      {selectedNeed && (
        <FloatingNeedDetailModal
          need={selectedNeed}
          donorName={donorName}
          activeCommunities={activeCommunities}
          initialCommunityId={initialCommunityId}
          onClose={() => onSelectNeed(null)}
          onRefreshNeed={onRefreshNeed}
          onSubmitDonation={onSubmitDonation}
        />
      )}
    </section>
  );
}

interface FloatingNeedDetailModalProps {
  need: DonorNeedPreview;
  donorName: string;
  activeCommunities: DonorCommunityPreview[];
  initialCommunityId?: string;
  onClose: () => void;
  onRefreshNeed?: (needId: string) => Promise<void>;
  onSubmitDonation: (draft: SubmitDonationDraft) => Promise<boolean>;
}

function FloatingNeedDetailModal({
  need,
  donorName,
  activeCommunities,
  initialCommunityId,
  onClose,
  onRefreshNeed,
  onSubmitDonation,
}: FloatingNeedDetailModalProps) {
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    closeButtonRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    scrollBodyRef.current?.scrollTo({ top: 0 });
  }, [need.id]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const modalMarkup = (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-30 bg-[#2B1A12]/16 backdrop-blur-[3px] transition-opacity"
      />
      <div
        className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center px-3 pt-20 pb-16 sm:px-6 sm:pt-24 sm:pb-6"
        role="presentation"
      >
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className="pointer-events-auto relative flex max-h-[calc(100vh-9.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border border-[#FCF4EE]/90 bg-[#FCF4EE]/95 shadow-[0_20px_56px_rgba(43,26,18,0.22)] backdrop-blur-md sm:max-h-[calc(100vh-8rem)]"
        >
          <div className="shrink-0 border-b border-[#EBD4C6] bg-[#FAF0E8]/92 px-6 py-5 backdrop-blur-sm sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#F2D9C9] px-3 py-1 text-[11px] font-semibold text-[#3A2016]">
                    {need.category}
                  </span>
                  <UrgencyBadge urgency={need.urgency} />
                  {need.occasionTag && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/35 bg-[#F6E8DF] px-2.5 py-0.5 text-[11px] font-semibold text-[#B85F38]">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      {need.occasionTag}
                    </span>
                  )}
                </div>
                <h3
                  id={titleId}
                  className="font-display text-xl leading-snug text-[#2B1A12] break-words sm:text-2xl"
                >
                  {need.title}
                </h3>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {onRefreshNeed && (
                  <CardRefreshButton
                    compact
                    onRefresh={() => onRefreshNeed(need.id)}
                    title="Refresh latest request quantities and items"
                  />
                )}
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Close need details"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#EBD4C6] bg-[#FCF4EE] text-[#3A2016] transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={scrollBodyRef}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-6 sm:px-8 sm:py-7"
          >
            <NeedDetailPanel
              key={need.id}
              need={need}
              donorName={donorName}
              activeCommunities={activeCommunities}
              initialCommunityId={initialCommunityId}
              overlay
              onRefreshNeed={onRefreshNeed}
              onSubmitDonation={onSubmitDonation}
            />
          </div>
        </div>
      </div>
    </>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalMarkup, document.body)
    : modalMarkup;
}

interface ExploreWorkspaceContentProps {
  searchTerm: string;
  onSearchChange: (val: string) => void;
  institutionScope: InstitutionScopeFilter;
  onScopeChange: (scope: InstitutionScopeFilter) => void;
  categories: string[];
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  selectedUrgency: 'ALL' | NeedUrgency;
  onUrgencyChange: (urg: 'ALL' | NeedUrgency) => void;
  filteredNeeds: DonorNeedPreview[];
  spotlightNeed: DonorNeedPreview | null;
  activeNeed: DonorNeedPreview | null;
  donorName: string;
  onSelectNeed: (need: DonorNeedPreview | null) => void;
  onRefreshNeed?: (needId: string) => Promise<void>;
  onRequestLocation?: () => Promise<void>;
  locationStatus: DonorLocationStatus;
  locationError?: string | null;
}

function ExploreWorkspaceContent({
  searchTerm,
  onSearchChange,
  institutionScope,
  onScopeChange,
  categories,
  selectedCategory,
  onCategoryChange,
  selectedUrgency,
  onUrgencyChange,
  filteredNeeds,
  spotlightNeed,
  activeNeed,
  onSelectNeed,
  onRefreshNeed,
  onRequestLocation,
  locationStatus,
  locationError,
}: ExploreWorkspaceContentProps) {
  const [locating, setLocating] = useState(false);

  const handleDetectLocation = async () => {
    if (!onRequestLocation || locating) return;
    setLocating(true);
    try {
      await onRequestLocation();
    } catch {
      // The shared location control renders denied and unavailable states.
    } finally {
      setLocating(false);
    }
  };
  return (
    <div className="space-y-6">
      {/* Search & Multi-Chip Filter Studio */}
      <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 shadow-[0_2px_12px_rgba(80,40,20,0.06)] sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
                Explore Verified Needs
              </p>
            </div>
            <h2 className="mt-1.5 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              Find where a little from you helps most
            </h2>
          </div>

          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center lg:max-w-md">
            <div className="relative flex-1">
              <label htmlFor="explore-search-input" className="sr-only">
                Search needs, institutions, or neighbourhoods
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
                aria-hidden="true"
              />
              <input
                id="explore-search-input"
                type="search"
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search items, homes, or area..."
                className="h-11 w-full rounded-full border border-[#EBD4C6] bg-[#F6E8DF]/75 pr-4 pl-11 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/80 focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              />
            </div>

            {onRequestLocation && (
              <DonorLocationControl
                status={locationStatus}
                errorMessage={locationError}
                busy={locating}
                onEnable={() => void handleDetectLocation()}
                onRefresh={() => void handleDetectLocation()}
              />
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'ALL', label: 'All Institutions' },
              { key: 'ORPHANAGE', label: 'Orphanages' },
              { key: 'OLD_AGE_HOME', label: 'Old-Age Homes' },
            ] as const
          ).map((scope) => {
            const active = institutionScope === scope.key;
            return (
              <button
                key={scope.key}
                type="button"
                onClick={() => onScopeChange(scope.key)}
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] hover:border-[#B85F38]'
                }`}
              >
                {scope.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#EBD4C6]/80 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => onCategoryChange(cat)}
                className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                  selectedCategory === cat
                    ? 'bg-[#B85F38] text-[#FCF4EE]'
                    : 'bg-[#F6E8DF] text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'CRITICAL', 'HIGH', 'MEDIUM'] as const).map((urg) => (
              <button
                key={urg}
                type="button"
                onClick={() => onUrgencyChange(urg)}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  selectedUrgency === urg
                    ? 'border-[#3A2016] bg-[#E9B68F]/70 text-[#3A2016]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                {urg === 'ALL' ? 'Any Urgency' : urg}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Priority Spotlight Card */}
      {spotlightNeed && (
        <div className="rounded-[26px] border border-[#3A2016] bg-[#3A2016] p-6 text-[#FCF4EE] shadow-[0_14px_30px_rgba(58,32,22,0.18)] sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B85F38] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FCF4EE]">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  Priority Spotlight · {spotlightNeed.urgency}
                </span>
                <span className="rounded-full border border-[#E9B68F]/40 px-3.5 py-1 text-xs font-medium text-[#E9B68F]">
                  {spotlightNeed.area}, {spotlightNeed.city} ·{' '}
                  {formatDonorDistance(
                    spotlightNeed.distanceKm,
                    spotlightNeed.distanceLabel,
                    spotlightNeed.distanceAccuracy
                  )}
                </span>
                {spotlightNeed.locationAttribution && (
                  <span className="text-[10px] text-[#F2D9C9]/80">
                    {spotlightNeed.locationAttribution}
                  </span>
                )}
              </div>
              <h3 className="font-display text-2xl leading-snug text-[#FCF4EE] sm:text-3xl">
                {spotlightNeed.title}
              </h3>
              <p className="max-w-2xl text-sm leading-relaxed text-[#F2D9C9]/90">
                <strong className="font-semibold text-[#FCF4EE]">
                  {spotlightNeed.institutionName}
                </strong>{' '}
                still needs{' '}
                <strong className="text-[#E9B68F]">
                  {spotlightNeed.remainingQuantity} {spotlightNeed.unit}
                </strong>{' '}
                of {spotlightNeed.requiredQuantity} {spotlightNeed.unit}.{' '}
                {spotlightNeed.description}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSelectNeed(spotlightNeed)}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#E9B68F] px-6 py-3 text-sm font-bold text-[#3A2016] transition-colors hover:bg-[#FCF4EE]"
            >
              <span>Pledge Now</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Responsive Two-Column Needs Grid */}
      {filteredNeeds.length === 0 ? (
        <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-10 text-center">
          <PackageOpen
            className="mx-auto h-9 w-9 text-[#B85F38]"
            aria-hidden="true"
          />
          <h3 className="mt-3 font-display text-xl text-[#2B1A12]">
            No matching needs found
          </h3>
          <p className="mt-1.5 text-sm text-[#8A6A5C]">
            Try resetting a category, urgency, or institution filter above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {filteredNeeds.map((need) => {
            const isSelected = activeNeed?.id === need.id;
            const fulfilled = Math.max(
              0,
              need.requiredQuantity - need.remainingQuantity
            );
            const progressPct =
              need.requiredQuantity > 0
                ? Math.min(
                    100,
                    Math.round((fulfilled / need.requiredQuantity) * 100)
                  )
                : 0;
            const itemsList = Array.isArray(need.items) ? need.items : [];
            const visibleItems = itemsList.slice(0, 3);
            const remainingItemsCount = Math.max(0, itemsList.length - visibleItems.length);

            return (
              <article
                key={need.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onClick={() => onSelectNeed(need)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectNeed(need);
                  }
                }}
                className={`hridaya-card-interactive flex h-full w-full cursor-pointer flex-col justify-between rounded-[24px] border bg-[#FCF4EE] p-6 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] sm:p-7 ${
                  isSelected
                    ? 'border-[#B85F38] shadow-[0_10px_28px_rgba(184,95,56,0.2)] ring-2 ring-[#B85F38]/25'
                    : 'border-[#EBD4C6] shadow-[0_2px_10px_rgba(80,40,20,0.06)] hover:border-[#B85F38]'
                }`}
              >
                <div className="min-w-0 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#F2D9C9] px-3 py-1 text-[11px] font-semibold text-[#3A2016]">
                        {need.category}
                      </span>
                      {need.occasionTag && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/35 bg-[#F6E8DF] px-2.5 py-0.5 text-[11px] font-semibold text-[#B85F38]">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          Occasion
                        </span>
                      )}
                    </div>
                    <div
                      className="flex flex-wrap items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <UrgencyBadge urgency={need.urgency} />
                      {onRefreshNeed && (
                        <CardRefreshButton
                          compact
                          onRefresh={() => onRefreshNeed(need.id)}
                          title="Refresh request progress"
                        />
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="font-display text-xl leading-snug text-[#2B1A12] break-words sm:text-[22px]">
                      {need.title}
                    </h3>

                    <div className="space-y-1 text-xs font-medium text-[#8A6A5C]">
                      <p className="flex items-center gap-2 text-[#3A2016]">
                        <Building2
                          className="h-3.5 w-3.5 shrink-0 text-[#B85F38]"
                          aria-hidden="true"
                        />
                        <span className="break-words">{need.institutionName}</span>
                      </p>
                      <p className="flex items-center gap-2">
                        <MapPin
                          className="h-3.5 w-3.5 shrink-0 text-[#B85F38]"
                          aria-hidden="true"
                        />
                        <span>
                          {need.area}, {need.city} ·{' '}
                          {formatDonorDistance(need.distanceKm, need.distanceLabel, need.distanceAccuracy)}
                        </span>
                      </p>
                      {need.locationAttribution && (
                        <p className="pl-5 text-[10px] text-[#8A6A5C]">
                          {need.locationAttribution}
                        </p>
                      )}
                    </div>
                  </div>

                  {need.description && (
                    <p className="line-clamp-2 text-sm leading-relaxed text-[#6F5044]">
                      {need.description}
                    </p>
                  )}

                  {visibleItems.length > 0 && (
                    <div className="space-y-2 rounded-2xl border border-[#EBD4C6]/80 bg-[#F6E8DF]/55 p-3.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[#6F5044]">
                        <span className="inline-flex items-center gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                          Requested Items ({itemsList.length})
                        </span>
                        {remainingItemsCount > 0 && (
                          <span className="rounded-full bg-[#FCF4EE] px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-[#8A6A5C]">
                            +{remainingItemsCount} more
                          </span>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        {visibleItems.map((it) => (
                          <div
                            key={it.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-[#FCF4EE] px-3 py-2 text-xs"
                          >
                            <span className="min-w-0 flex-1 truncate font-semibold text-[#2B1A12]">
                              {it.itemName}
                            </span>
                            <span className="shrink-0 font-bold text-[#B85F38]">
                              {it.availableQuantity}/{it.quantityRequired} {it.unit}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 space-y-3 border-t border-[#EBD4C6] pt-4">
                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="text-sm font-bold text-[#B85F38]">
                      {need.remainingQuantity} {need.unit} needed
                    </span>
                    <span className="font-medium text-[#8A6A5C]">
                      {fulfilled} / {need.requiredQuantity} fulfilled ({progressPct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2D9C9]">
                    <div
                      className="h-full rounded-full bg-[#B85F38] transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-end pt-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors">
                      Inspect &amp; Contribute
                      <ArrowRight className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
