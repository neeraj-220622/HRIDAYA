import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  fetchNearbyInstitutionsApi,
  formatDonorDistance,
} from './d-donor.service';
import type {
  DonorNeedPreview,
  InstitutionType,
  NearbyInstitutionItem,
  NearbyInstitutionsResponse,
  NearbyRadiusKm,
} from './d-donor.types';
import { UrgencyBadge } from './d-status-badge';
import { DonorLocationControl, type DonorLocationStatus } from './d-location-control';

const RADIUS_OPTIONS: ReadonlyArray<NearbyRadiusKm> = [5, 10, 25, 50];
const DEFAULT_RADIUS_KM: NearbyRadiusKm = 10;

type InstitutionTypeFilter = 'ALL' | InstitutionType;

export interface NearbyInstitutionsBrowserProps {
  donorLocation?: { latitude: number; longitude: number } | null;
  onSelectNeed: (need: DonorNeedPreview) => void;
  onRequestLocation?: () => Promise<void>;
  locationStatus: DonorLocationStatus;
  locationError?: string | null;
}

function formatInstitutionTypeLabel(type: InstitutionType): string {
  return type === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home';
}

export function NearbyInstitutionsBrowser({
  donorLocation,
  onSelectNeed,
  onRequestLocation,
  locationStatus,
  locationError,
}: NearbyInstitutionsBrowserProps) {
  const [radiusKm, setRadiusKm] = useState<NearbyRadiusKm>(DEFAULT_RADIUS_KM);
  const [institutionType, setInstitutionType] =
    useState<InstitutionTypeFilter>('ALL');
  const [localityInput, setLocalityInput] = useState('');
  const [committedLocality, setCommittedLocality] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [response, setResponse] =
    useState<NearbyInstitutionsResponse | null>(null);
  const [expandedNeedsMap, setExpandedNeedsMap] = useState<
    Record<string, boolean>
  >({});

  const localityInputRef = useRef<HTMLInputElement>(null);
  const requestCounterRef = useRef(0);

  const hasCoords = Boolean(
    donorLocation &&
      typeof donorLocation.latitude === 'number' &&
      typeof donorLocation.longitude === 'number'
  );
  const activeLocality = committedLocality.trim();
  const hasValidLocality = activeLocality.length >= 2;
  const canQuery = hasValidLocality || hasCoords;

  const runSearch = useCallback(async () => {
    if (!canQuery) {
      setResponse(null);
      setFetchError(null);
      return;
    }

    const requestId = ++requestCounterRef.current;
    setIsLoading(true);
    setFetchError(null);

    try {
      const data = await fetchNearbyInstitutionsApi({
        ...(hasValidLocality
          ? { search: activeLocality }
          : hasCoords && donorLocation
            ? {
                lat: donorLocation.latitude,
                lng: donorLocation.longitude,
                radiusKm,
              }
            : {}),
        ...(institutionType !== 'ALL' ? { institutionType } : {}),
      });

      if (requestId === requestCounterRef.current) {
        setResponse(data);
      }
    } catch (err: unknown) {
      if (requestId === requestCounterRef.current) {
        setFetchError(
          err instanceof Error
            ? err.message
            : 'Unable to load verified institutions right now.'
        );
      }
    } finally {
      if (requestId === requestCounterRef.current) {
        setIsLoading(false);
      }
    }
  }, [
    canQuery,
    hasValidLocality,
    activeLocality,
    hasCoords,
    donorLocation,
    radiusKm,
    institutionType,
  ]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  const handleUseMyLocation = async () => {
    if (!onRequestLocation || locating) return;
    setLocating(true);
    setLocationNotice(null);
    setFetchError(null);

    try {
      await onRequestLocation();
      // Switch back to GPS mode cleanly once coordinates are granted
      setCommittedLocality('');
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 1) {
        setLocationNotice(
          'Location permission was denied. Search by city, area, or district below to discover verified homes without sharing GPS.'
        );
      } else {
        setLocationNotice(
          'Unable to detect GPS coordinates right now. You can enter your city, area, or district below instead.'
        );
      }
      localityInputRef.current?.focus();
    } finally {
      setLocating(false);
    }
  };

  const handleLocalitySubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = localityInput.trim();
    if (trimmed.length < 2) {
      setLocationNotice(
        'Enter at least 2 characters (for example: Kochi, Indiranagar, or Bengaluru) to search.'
      );
      localityInputRef.current?.focus();
      return;
    }
    setLocationNotice(null);
    setCommittedLocality(trimmed);
  };

  const handleClearLocality = () => {
    setLocalityInput('');
    setCommittedLocality('');
    setLocationNotice(null);
    if (!hasCoords) {
      setResponse(null);
    }
  };

  const toggleShowAllNeeds = (institutionId: string) => {
    setExpandedNeedsMap((prev) => ({
      ...prev,
      [institutionId]: !prev[institutionId],
    }));
  };

  const institutions: NearbyInstitutionItem[] = response?.institutions ?? [];
  const activeMode = response?.searchMode ?? (hasValidLocality ? 'LOCALITY' : 'COORDINATES');

  return (
    <div className="space-y-6">
      {/* Discovery Controls Panel */}
      <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 shadow-[0_2px_12px_rgba(80,40,20,0.06)] sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
              Verified Nearby Homes
            </p>
            <h2 className="mt-1.5 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              Discover verified orphanages &amp; old-age homes
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#6F5044]">
              Share your current location for accurate radius filtering, or
              search manually by neighbourhood, city, or district. Only
              admin-approved institutions are shown.
            </p>
          </div>

          {onRequestLocation && (
            <DonorLocationControl
              status={locationStatus}
              errorMessage={locationError}
              busy={locating}
              compact
              onEnable={() => void handleUseMyLocation()}
              onRefresh={() => void handleUseMyLocation()}
            />
          )}
        </div>

        {/* Locality Search Form */}
        <form
          onSubmit={handleLocalitySubmit}
          className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <label htmlFor="nearby-locality-input" className="sr-only">
              Search by area, city, or district
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
              aria-hidden="true"
            />
            <input
              ref={localityInputRef}
              id="nearby-locality-input"
              type="search"
              value={localityInput}
              onChange={(e) => setLocalityInput(e.target.value)}
              placeholder="Search locality, city, or district (e.g. Indiranagar, Kochi)..."
              className="h-11 w-full rounded-full border border-[#EBD4C6] bg-[#F6E8DF]/75 pr-10 pl-11 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/80 focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            />
            {localityInput && (
              <button
                type="button"
                onClick={handleClearLocality}
                aria-label="Clear locality search"
                className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-full p-1 text-[#8A6A5C] hover:bg-[#EBD4C6]/60 hover:text-[#3A2016]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="submit"
            className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#B85F38] bg-[#F6E8DF] px-5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#B85F38] hover:text-[#FCF4EE]"
          >
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Search Locality</span>
          </button>
        </form>

        {/* Permission Denied / Validation Notice */}
        {locationNotice && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#B85F38]/35 bg-[#F6E8DF] px-4 py-3 text-xs font-medium text-[#3A2016]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#B85F38]"
              aria-hidden="true"
            />
            <span>{locationNotice}</span>
          </div>
        )}

        {/* Radius & Institution Type Filters */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[#EBD4C6]/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[#8A6A5C]">
              Radius:
            </span>
            {RADIUS_OPTIONS.map((option) => {
              const isSelected = radiusKm === option;
              const disabled = hasValidLocality;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={disabled}
                  onClick={() => setRadiusKm(option)}
                  title={
                    disabled
                      ? 'Clear locality search to filter GPS results by radius'
                      : `Filter within ${option} km`
                  }
                  className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    isSelected
                      ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                      : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] hover:border-[#B85F38]'
                  }`}
                >
                  {option} km
                </button>
              );
            })}
            {hasValidLocality && (
              <span className="text-[11px] font-medium text-[#8A6A5C]">
                (Radius applies to GPS mode)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[#8A6A5C]">
              Type:
            </span>
            {(
              [
                { key: 'ALL', label: 'All Homes' },
                { key: 'ORPHANAGE', label: 'Orphanages' },
                { key: 'OLD_AGE_HOME', label: 'Old-Age Homes' },
              ] as const
            ).map((scope) => {
              const active = institutionType === scope.key;
              return (
                <button
                  key={scope.key}
                  type="button"
                  onClick={() => setInstitutionType(scope.key)}
                  className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#B85F38] bg-[#B85F38] text-[#FCF4EE]'
                      : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] hover:border-[#B85F38]'
                  }`}
                >
                  {scope.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Search Mode Pill */}
        {canQuery && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6F5044]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2D9C9]/70 px-3 py-1 font-semibold text-[#3A2016]">
                <CheckCircle2
                  className="h-3.5 w-3.5 text-[#3F7A4D]"
                  aria-hidden="true"
                />
                {activeMode === 'LOCALITY'
                  ? `Showing verified matches for "${activeLocality}"`
                  : `Showing verified homes within ${radiusKm} km of your location`}
              </span>
              {activeMode === 'LOCALITY' && hasCoords && (
                <button
                  type="button"
                  onClick={handleClearLocality}
                  className="cursor-pointer font-semibold text-[#B85F38] underline-offset-2 hover:underline"
                >
                  Switch back to GPS radius ({radiusKm} km)
                </button>
              )}
            </div>
            {response && !isLoading && (
              <span className="font-semibold text-[#3A2016]">
                {institutions.length}{' '}
                {institutions.length === 1 ? 'institution' : 'institutions'}{' '}
                found
              </span>
            )}
          </div>
        )}
      </div>

      {/* Privacy-Preserving Initial Prompt (before location or locality query) */}
      {!canQuery ? (
        <div className="rounded-[26px] border border-dashed border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center sm:p-12">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F2D9C9] text-[#B85F38]">
            <Compass className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-xl text-[#2B1A12]">
            Share your location or enter a locality to begin
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#6F5044]">
            To respect privacy and keep results relevant, verified homes are
            only displayed once you share GPS coordinates or enter a locality,
            city, or district above.
          </p>
        </div>
      ) : isLoading ? (
        <div
          aria-busy="true"
          className="grid gap-5 md:grid-cols-2"
        >
          {[0, 1].map((skeleton) => (
            <div
              key={skeleton}
              className="animate-pulse rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6"
            >
              <div className="h-5 w-28 rounded-full bg-[#F2D9C9]" />
              <div className="mt-4 h-7 w-2/3 rounded-lg bg-[#F2D9C9]" />
              <div className="mt-2 h-4 w-1/2 rounded bg-[#F6E8DF]" />
              <div className="mt-5 h-20 w-full rounded-2xl bg-[#F6E8DF]" />
            </div>
          ))}
        </div>
      ) : fetchError ? (
        <div
          role="alert"
          className="rounded-[24px] border border-[#D9826C] bg-[#FCF4EE] p-6 text-center sm:p-8"
        >
          <p className="font-semibold text-[#8C3723]">{fetchError}</p>
          <button
            type="button"
            onClick={() => void runSearch()}
            className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry Search
          </button>
        </div>
      ) : institutions.length === 0 ? (
        <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center sm:p-10">
          <Building2
            className="mx-auto h-8 w-8 text-[#B85F38]/70"
            aria-hidden="true"
          />
          <h3 className="mt-3 font-display text-xl text-[#2B1A12]">
            {activeMode === 'LOCALITY'
              ? `No approved institutions matched "${activeLocality}"`
              : `No approved institutions within ${radiusKm} km`}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#6F5044]">
            {activeMode === 'LOCALITY'
              ? 'Try another city, area, or district spelling, or switch the institution type filter back to All Homes.'
              : 'Try expanding the search radius up to 50 km, changing the institution type filter, or searching manually by city or district.'}
          </p>
          {activeMode === 'COORDINATES' && radiusKm < 50 && (
            <button
              type="button"
              onClick={() => setRadiusKm(50)}
              className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
            >
              Expand Radius to 50 km
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {institutions.map((institution) => {
            const isExpanded = Boolean(expandedNeedsMap[institution.id]);
            const visibleNeeds = isExpanded
              ? institution.openNeeds
              : institution.openNeeds.slice(0, 3);
            const hasMoreNeeds = institution.openNeeds.length > 3;

            const locationText = [
              institution.area,
              institution.city,
              institution.district,
              institution.state,
            ]
              .filter((part) => Boolean(part && part.trim()))
              .join(', ');

            const distanceText = formatDonorDistance(
              institution.distanceKm,
              institution.distanceLabel,
              institution.distanceAccuracy
            );

            return (
              <article
                key={institution.id}
                className="flex h-full flex-col justify-between rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.06)] transition-colors hover:border-[#B85F38]"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#F2D9C9] px-3 py-1 text-[11px] font-semibold text-[#3A2016]">
                        {formatInstitutionTypeLabel(institution.institutionType)}
                      </span>
                      {institution.verified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#2E6B3E]">
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Verified Home
                        </span>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-xs font-semibold text-[#3A2016]">
                      <MapPin
                        className="h-3.5 w-3.5 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      {distanceText}
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-xl leading-snug text-[#2B1A12] sm:text-[22px]">
                    {institution.name}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-[#6F5044]">
                    {locationText || 'Location details verified'}
                  </p>
                  {institution.locationAttribution && (
                    <p className="mt-1 text-[10px] text-[#8A6A5C]">
                      {institution.locationAttribution}
                    </p>
                  )}

                  {/* Available Public Needs */}
                  <div className="mt-4 border-t border-[#EBD4C6]/80 pt-4">
                    <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#8A6A5C]">
                      <span>Available Needs</span>
                      <span>
                        {institution.openNeedsCount}{' '}
                        {institution.openNeedsCount === 1
                          ? 'active request'
                          : 'active requests'}
                      </span>
                    </div>

                    {institution.openNeeds.length === 0 ? (
                      <p className="mt-2.5 rounded-2xl bg-[#F6E8DF]/70 px-3.5 py-2.5 text-xs text-[#6F5044]">
                        No open public item requests right now. Check back soon
                        for newly posted needs.
                      </p>
                    ) : (
                      <div className="mt-2.5 space-y-2">
                        {visibleNeeds.map((need) => (
                          <button
                            key={need.id}
                            type="button"
                            onClick={() => onSelectNeed(need)}
                            className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 px-3.5 py-2.5 text-left transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9]/65"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-semibold text-[#2B1A12]">
                                  {need.title}
                                </span>
                                <UrgencyBadge urgency={need.urgency} />
                              </div>
                              <p className="mt-0.5 text-xs text-[#6F5044]">
                                {need.remainingQuantity} {need.unit} needed ·{' '}
                                {need.category}
                              </p>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FCF4EE] px-2.5 py-1 text-[11px] font-semibold text-[#B85F38] transition-transform group-hover:translate-x-0.5">
                              Contribute
                              <ArrowRight
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            </span>
                          </button>
                        ))}

                        {hasMoreNeeds && (
                          <button
                            type="button"
                            onClick={() => toggleShowAllNeeds(institution.id)}
                            className="cursor-pointer text-xs font-semibold text-[#B85F38] hover:underline"
                          >
                            {isExpanded
                              ? 'Show fewer requests'
                              : `Show all ${institution.openNeeds.length} requests`}
                          </button>
                        )}
                      </div>
                    )}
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
