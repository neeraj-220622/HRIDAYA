export interface Coordinates {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_KM = 6371;

export function isValidCoordinates(
  latitude: unknown,
  longitude: unknown
): boolean {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    return false;
  }
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return false;
  }
  // Reject placeholder (0, 0) coordinates in Indian deployment context
  if (latitude === 0 && longitude === 0) {
    return false;
  }
  return true;
}

export function normalizeCoordinates(
  latitude: unknown,
  longitude: unknown
): Coordinates | null {
  if (!isValidCoordinates(latitude, longitude)) {
    return null;
  }
  return {
    latitude: Number(latitude),
    longitude: Number(longitude),
  };
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates great-circle distance in kilometers using the Haversine formula.
 * Returns null if either coordinate pair is missing or invalid. Never uses a fake default.
 */
export function calculateHaversineDistanceKm(
  origin?: { latitude?: unknown; longitude?: unknown } | null,
  destination?: { latitude?: unknown; longitude?: unknown } | null
): number | null {
  if (!origin || !destination) {
    return null;
  }

  const from = normalizeCoordinates(origin.latitude, origin.longitude);
  const to = normalizeCoordinates(destination.latitude, destination.longitude);

  if (!from || !to) {
    return null;
  }

  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const rawKm = EARTH_RADIUS_KM * c;

  if (!Number.isFinite(rawKm)) {
    return null;
  }

  return Number(rawKm.toFixed(2));
}

export function formatDistanceLabel(distanceKm?: number | null): string {
  if (typeof distanceKm !== 'number' || !Number.isFinite(distanceKm) || distanceKm < 0) {
    return 'Distance unavailable';
  }
  if (distanceKm < 1) {
    const meters = Math.max(10, Math.round(distanceKm * 1000));
    return `${meters} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

/**
 * Parses optional Google Maps URLs or "lat, lng" strings stored in restaurant mapLocation.
 */
export function extractCoordinatesFromTextOrUrl(raw?: string | null): Coordinates | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  // Matches "@12.9716,77.5946" or "q=12.9716,77.5946" or "12.9716, 77.5946"
  const match = trimmed.match(/(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!match) {
    return null;
  }

  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return normalizeCoordinates(lat, lng);
}
