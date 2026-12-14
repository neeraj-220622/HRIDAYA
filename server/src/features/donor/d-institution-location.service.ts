import { env } from '../../config/env';
import { Institution, type IInstitution } from '../../models/institution.model';
import {
  isValidCoordinates,
  normalizeCoordinates,
  type Coordinates,
} from '../../services/location.service';

const GEOCODING_RETRY_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
const GEOCODING_MIN_INTERVAL_MS = 210;
const MAX_GEOCODES_PER_REQUEST = 25;
const GEOAPIFY_ATTRIBUTION = '© OpenStreetMap contributors · Powered by Geoapify';
const GEOCODING_SERVICE_STARTED_AT = Date.now();

type InstitutionWithLocation = {
  address: Partial<IInstitution['address']>;
  location?: Partial<IInstitution['location']>;
  _id: { toString(): string };
  verificationStatus?: string;
  isActive?: boolean;
};

interface GeoapifyProperties {
  lat?: unknown;
  lon?: unknown;
  result_type?: unknown;
  city?: unknown;
  district?: unknown;
  state?: unknown;
  county?: unknown;
  formatted?: unknown;
  rank?: { confidence?: unknown; match_type?: unknown };
  datasource?: { attribution?: unknown };
}

interface GeoapifyFeature extends GeoapifyProperties {
  properties?: GeoapifyProperties;
}

function getFeatureProperties(feature: GeoapifyFeature): GeoapifyProperties {
  // format=json returns result fields directly; GeoJSON nests them under properties.
  return feature.properties ?? feature;
}

type GeocodeAttempt =
  | {
      result: {
        coordinates: Coordinates;
        accuracy: 'EXACT' | 'APPROXIMATE';
        resultType: string;
        attribution: string;
      };
      error?: undefined;
    }
  | { result: null; error: string };

function getGeoapifyApiKey(): string | undefined {
  if (process.env.GEOAPIFY_API_KEY !== undefined) {
    return process.env.GEOAPIFY_API_KEY.trim() || undefined;
  }
  return env.GEOAPIFY_API_KEY;
}

let lastGeocodingRequestAt = 0;
let geocodingQueue: Promise<void> = Promise.resolve();
const pendingGeocodes = new Map<string, Promise<void>>();

function locationHasValidCoordinates(location?: Partial<IInstitution['location']>): boolean {
  return isValidCoordinates(location?.latitude, location?.longitude);
}

function canRetryGeocoding(location?: Partial<IInstitution['location']>): boolean {
  if (!location?.geocodingAttemptedAt) return true;
  const attemptedAt = new Date(location.geocodingAttemptedAt).getTime();
  if (!Number.isFinite(attemptedAt)) return true;
  // A service restart is a configuration boundary: retry prior failures once, so
  // adding/fixing the provider key does not leave an institution stuck for 30 days.
  if (attemptedAt < GEOCODING_SERVICE_STARTED_AT) return true;
  return Date.now() - attemptedAt >= GEOCODING_RETRY_AFTER_MS;
}

function addressQuery(address: Partial<IInstitution['address']>): string {
  return [address.street, address.city, address.district, address.state, address.postalCode, address.country]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
}

function localityQuery(address: Partial<IInstitution['address']>): string {
  return [address.city, address.district, address.state, address.country]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
}

function normalizeLocalityPart(value: unknown): string {
  return typeof value === 'string'
    ? value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
    : '';
}

function resultMatchesInstitutionLocality(
  feature: GeoapifyFeature,
  address: Partial<IInstitution['address']>
): boolean {
  const properties = getFeatureProperties(feature);
  const expectedCityDistrict = [address.city, address.district]
    .map(normalizeLocalityPart)
    .filter(Boolean);
  const expectedState = normalizeLocalityPart(address.state);
  const returnedLocality = [
    properties?.city,
    properties?.district,
    properties?.county,
    properties?.state,
    properties?.formatted,
  ]
    .map(normalizeLocalityPart)
    .filter(Boolean);
  const cityOrDistrictMatches = expectedCityDistrict.some((expected) =>
    returnedLocality.some((actual) => actual.includes(expected))
  );
  const returnedState = normalizeLocalityPart(properties?.state);
  const formatted = normalizeLocalityPart(properties?.formatted);
  const stateMatches =
    !expectedState ||
    !returnedState ||
    returnedState.includes(expectedState) ||
    formatted.includes(expectedState);
  return cityOrDistrictMatches && stateMatches;
}

function isPreciseResult(feature: GeoapifyFeature): boolean {
  const properties = getFeatureProperties(feature);
  const resultType = typeof properties?.result_type === 'string'
    ? properties.result_type.toLowerCase()
    : '';
  const confidence = Number(properties?.rank?.confidence);
  const matchType = typeof properties?.rank?.match_type === 'string'
    ? properties.rank.match_type.toLowerCase()
    : '';
  return ['building', 'amenity'].includes(resultType) &&
    ['full_match', 'match_by_building'].includes(matchType) &&
    Number.isFinite(confidence) && confidence >= 0.7;
}

async function waitForProviderSlot(): Promise<void> {
  const slot = geocodingQueue.then(async () => {
    const delay = Math.max(0, GEOCODING_MIN_INTERVAL_MS - (Date.now() - lastGeocodingRequestAt));
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    lastGeocodingRequestAt = Date.now();
  });
  geocodingQueue = slot.catch(() => undefined);
  await slot;
}

async function geocode(
  query: string,
  address: Partial<IInstitution['address']>
): Promise<GeocodeAttempt> {
  const apiKey = getGeoapifyApiKey();
  if (!apiKey) return { result: null, error: 'MISSING_API_KEY' };
  if (!query) return { result: null, error: 'EMPTY_QUERY' };
  await waitForProviderSlot();

  try {
    const url = new URL('https://api.geoapify.com/v1/geocode/search');
    url.searchParams.set('text', query);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', '1');
    url.searchParams.set('filter', 'countrycode:in');
    url.searchParams.set('apiKey', apiKey);
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) {
      const error = response.status === 401
        ? 'HTTP_401_INVALID_API_KEY'
        : response.status === 403
          ? 'HTTP_403_FORBIDDEN'
          : response.status === 429
            ? 'HTTP_429_RATE_OR_CREDIT_LIMIT'
            : response.status >= 500
              ? `HTTP_${response.status}_PROVIDER_ERROR`
              : `HTTP_${response.status}_REQUEST_REJECTED`;
      return { result: null, error };
    }
    let body: { results?: GeoapifyFeature[] };
    try {
      body = (await response.json()) as { results?: GeoapifyFeature[] };
    } catch {
      return { result: null, error: 'INVALID_RESPONSE_JSON' };
    }
    const feature = body.results?.[0];
    if (!feature) return { result: null, error: 'NO_RESULT' };
    const properties = getFeatureProperties(feature);
    const coords = normalizeCoordinates(properties.lat, properties.lon);
    if (!coords) return { result: null, error: 'INVALID_COORDINATES' };
    const resultType = typeof properties.result_type === 'string'
      ? properties.result_type.toLowerCase()
      : '';
    const confidence = Number(properties.rank?.confidence);
    if (!Number.isFinite(confidence) || confidence < 0.3) {
      return { result: null, error: 'LOW_CONFIDENCE' };
    }
    if (!resultMatchesInstitutionLocality(feature, address)) {
      return { result: null, error: 'LOCALITY_MISMATCH' };
    }
    const dataSourceAttribution = typeof properties.datasource?.attribution === 'string'
      ? properties.datasource.attribution.trim()
      : '';
    return {
      result: {
        coordinates: coords,
        accuracy: isPreciseResult(feature) ? 'EXACT' : 'APPROXIMATE',
        resultType,
        attribution: dataSourceAttribution
          ? `${dataSourceAttribution} · Powered by Geoapify`
          : GEOAPIFY_ATTRIBUTION,
      },
    };
  } catch (error) {
    const code = (error as { cause?: { code?: unknown }; code?: unknown })?.cause?.code ??
      (error as { code?: unknown })?.code;
    return {
      result: null,
      error:
        error instanceof Error && error.name === 'TimeoutError'
          ? 'NETWORK_TIMEOUT'
          : typeof code === 'string' && /^[A-Z0-9_]+$/.test(code)
            ? `NETWORK_${code}`
            : 'NETWORK_ERROR',
    };
  }
}

function missingCoordinateFilter(id: unknown) {
  return {
    _id: id,
    verificationStatus: 'APPROVED',
    isActive: true,
    $or: [
      { 'location.latitude': { $exists: false } },
      { 'location.longitude': { $exists: false } },
      { 'location.latitude': null },
      { 'location.longitude': null },
      { 'location.latitude': { $lt: -90 } },
      { 'location.latitude': { $gt: 90 } },
      { 'location.longitude': { $lt: -180 } },
      { 'location.longitude': { $gt: 180 } },
      { 'location.latitude': 0, 'location.longitude': 0 },
    ],
  };
}

async function resolveOne(institution: InstitutionWithLocation): Promise<void> {
  const id = institution._id.toString();
  const pending = pendingGeocodes.get(id);
  if (pending) return pending;

  const operation = (async () => {
    const addressAttempt = await geocode(addressQuery(institution.address), institution.address);
    const addressLevelResult = addressAttempt.result && !['city', 'district', 'state', 'county', 'suburb', 'postcode'].includes(addressAttempt.result.resultType)
      ? addressAttempt.result
      : null;
    const result = addressLevelResult
      ? { ...addressLevelResult, source: 'GEOCODED_ADDRESS' as const }
      : null;
    const terminalProviderFailure =
      !addressAttempt.result &&
      (addressAttempt.error.startsWith('HTTP_') ||
        addressAttempt.error.startsWith('NETWORK_') ||
        addressAttempt.error === 'INVALID_RESPONSE_JSON');
    const localityAttempt = result || terminalProviderFailure
      ? null
      : await geocode(localityQuery(institution.address), institution.address);
    const localityResult = localityAttempt?.result
      ? {
          ...localityAttempt.result,
          accuracy: 'APPROXIMATE' as const,
          source: 'GEOCODED_LOCALITY' as const,
        }
      : null;
    const resolved = result ?? localityResult;
    const failureReason = terminalProviderFailure
      ? addressAttempt.error
      : localityAttempt && !localityAttempt.result
        ? localityAttempt.error
        : !addressAttempt.result
          ? addressAttempt.error
          : 'NON_BUILDING_ADDRESS_RESULT';
    const attemptedAt = new Date();
    const update = resolved
      ? {
          $set: {
            'location.latitude': resolved.coordinates.latitude,
            'location.longitude': resolved.coordinates.longitude,
            'location.coordinateAccuracy': resolved.accuracy,
            'location.coordinateSource': resolved.source,
            'location.coordinateAttribution': resolved.attribution,
            'location.geocodingAttemptedAt': attemptedAt,
            'location.geocodingStatus': resolved.accuracy === 'EXACT'
              ? 'RESOLVED_EXACT'
              : 'RESOLVED_APPROXIMATE',
            geoLocation: {
              type: 'Point',
              coordinates: [resolved.coordinates.longitude, resolved.coordinates.latitude],
            },
          },
          $unset: { 'location.geocodingError': 1 },
        }
      : {
          $set: {
            'location.geocodingAttemptedAt': attemptedAt,
            'location.geocodingStatus': 'FAILED',
            'location.geocodingError': failureReason,
          },
        };

    const saved = await Institution.findOneAndUpdate(
      missingCoordinateFilter(institution._id),
      update,
      { new: true }
    );
    if (saved?.location) institution.location = saved.location;
    if (resolved) {
      console.info('[institution-geocoding]', {
        institutionId: id,
        status: resolved.accuracy === 'EXACT' ? 'RESOLVED_EXACT' : 'RESOLVED_APPROXIMATE',
        source: resolved.source,
      });
    } else {
      console.warn('[institution-geocoding]', {
        institutionId: id,
        status: 'FAILED',
        reason: failureReason,
      });
    }
  })();

  pendingGeocodes.set(id, operation);
  try {
    await operation;
  } finally {
    pendingGeocodes.delete(id);
  }
}

/** Resolves/cache coordinates for approved, active records that have no valid coordinates. */
export async function resolveMissingInstitutionCoordinates<T extends InstitutionWithLocation>(
  institutions: T[]
): Promise<T[]> {
  if (!getGeoapifyApiKey()) return institutions;
  const candidates = institutions
    .filter((institution) => !locationHasValidCoordinates(institution.location) && canRetryGeocoding(institution.location))
    .slice(0, MAX_GEOCODES_PER_REQUEST);
  for (const institution of candidates) await resolveOne(institution);
  return institutions;
}

