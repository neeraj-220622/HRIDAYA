import assert from 'node:assert/strict';
import test, { afterEach, mock } from 'node:test';
import { Types } from 'mongoose';
import { Institution } from '../../src/models/institution.model';
import { NeedModel } from '../../src/features/institution/i-need.model';
import { resolveMissingInstitutionCoordinates } from '../../src/features/donor/d-institution-location.service';
import { discoverNearbyVerifiedInstitutions } from '../../src/features/donor/d-nearby-institutions.service';

const savedApiKey = process.env.GEOAPIFY_API_KEY;

afterEach(() => {
  mock.restoreAll();
  if (savedApiKey === undefined) delete process.env.GEOAPIFY_API_KEY;
  else process.env.GEOAPIFY_API_KEY = savedApiKey;
});

function makeTestInstitution(location: Record<string, unknown> = {}) {
  return {
    _id: new Types.ObjectId(),
    name: 'Clearly Labelled Synthetic Test Institution',
    address: {
      street: 'Synthetic Test Fixture Road',
      city: 'Fixture City',
      district: 'Fixture District',
      state: 'Fixture State',
      postalCode: '000000',
      country: 'India',
    },
    location: { area: 'Fixture Area', ...location },
    verificationStatus: 'APPROVED',
    isActive: true,
  };
}

function mockSavedLocation(institution: ReturnType<typeof makeTestInstitution>) {
  const updates: unknown[] = [];
  mock.method(Institution, 'findOneAndUpdate', async (_filter: unknown, update: unknown) => {
    updates.push(update);
    const set = (update as { $set: Record<string, unknown> }).$set;
    const location = { ...institution.location };
    for (const [path, value] of Object.entries(set)) {
      if (path.startsWith('location.')) location[path.slice('location.'.length)] = value;
    }
    institution.location = location;
    return institution;
  });
  return updates;
}

function mockGeocodingResponses(results: Array<Record<string, unknown>>[]) {
  let index = 0;
  const requests: string[] = [];
  mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    requests.push(String(input));
    const result = results[Math.min(index++, results.length - 1)];
    return new Response(JSON.stringify({ results: result }), { status: 200 });
  });
  return requests;
}

test('keeps valid saved coordinates and does not geocode over them', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-only-key';
  const institution = makeTestInstitution({ latitude: 12.25, longitude: 77.25, coordinateAccuracy: 'EXACT' });
  const requests = mockGeocodingResponses([]);

  await resolveMissingInstitutionCoordinates([institution]);

  assert.equal(institution.location.latitude, 12.25);
  assert.equal(requests.length, 0);
});

test('caches a precise full-address result and persists GeoJSON in longitude-latitude order', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-only-key';
  const institution = makeTestInstitution();
  const updates = mockSavedLocation(institution);
  const requests = mockGeocodingResponses([[
    { lat: 12.1, lon: 77.1, result_type: 'building', city: 'Fixture City', district: 'Fixture District', state: 'Fixture State', rank: { confidence: 0.95, match_type: 'full_match' }, datasource: { attribution: '© OpenStreetMap contributors' } },
  ]]);

  await resolveMissingInstitutionCoordinates([institution]);

  assert.equal(institution.location.coordinateAccuracy, 'EXACT');
  assert.equal(institution.location.coordinateSource, 'GEOCODED_ADDRESS');
  assert.equal(
    institution.location.coordinateAttribution,
    '© OpenStreetMap contributors · Powered by Geoapify'
  );
  assert.deepEqual((updates[0] as { $set: Record<string, unknown> }).$set.geoLocation, {
    type: 'Point',
    coordinates: [77.1, 12.1],
  });
  assert.equal(institution.location.latitude, 12.1);
  assert.equal(institution.location.longitude, 77.1);
  assert.match(requests[0], /Synthetic\+Test\+Fixture\+Road/);
});

test('falls back to city, district, state and country as approximate coordinates', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-only-key';
  const institution = makeTestInstitution();
  mockSavedLocation(institution);
  const requests = mockGeocodingResponses([
    [],
    [{ properties: { lat: 12.2, lon: 77.2, result_type: 'city', city: 'Fixture City', state: 'Fixture State', rank: { confidence: 0.9 } } }],
  ]);

  await resolveMissingInstitutionCoordinates([institution]);

  assert.equal(requests.length, 2);
  assert.match(requests[1], /Fixture\+City.*Fixture\+District.*Fixture\+State.*India/);
  assert.equal(institution.location.coordinateAccuracy, 'APPROXIMATE');
  assert.equal(institution.location.coordinateSource, 'GEOCODED_LOCALITY');
});

test('records failed lookups and does not call the provider again during the retry window', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-only-key';
  const institution = makeTestInstitution();
  mockSavedLocation(institution);
  const requests = mockGeocodingResponses([[]]);

  await resolveMissingInstitutionCoordinates([institution]);
  const failedAt = institution.location.geocodingAttemptedAt;
  await resolveMissingInstitutionCoordinates([institution]);

  assert.equal(institution.location.latitude, undefined);
  assert.ok(failedAt instanceof Date);
  assert.equal(requests.length, 2);
});

test('retries a failure recorded before the current backend process started', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-only-key';
  const institution = makeTestInstitution({
    geocodingAttemptedAt: new Date(Date.now() - 60 * 60 * 1000),
    geocodingStatus: 'FAILED',
    geocodingError: 'NETWORK_ERROR',
  });
  mockSavedLocation(institution);
  const requests = mockGeocodingResponses([
    [],
    [{ properties: { lat: 12.21, lon: 77.21, result_type: 'city', city: 'Fixture City', state: 'Fixture State', rank: { confidence: 1 } } }],
  ]);

  await resolveMissingInstitutionCoordinates([institution]);

  assert.equal(requests.length, 2);
  assert.equal(institution.location.coordinateAccuracy, 'APPROXIMATE');
  assert.equal(institution.location.geocodingStatus, 'RESOLVED_APPROXIMATE');
});

test('replaces invalid saved coordinates with an approximate locality result', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-only-key';
  const institution = makeTestInstitution({ latitude: 120, longitude: 77 });
  mockSavedLocation(institution);
  mockGeocodingResponses([[], [
    { properties: { lat: 12.3, lon: 77.3, result_type: 'city', city: 'Fixture City', state: 'Fixture State', rank: { confidence: 0.9 } } },
  ]]);

  await resolveMissingInstitutionCoordinates([institution]);

  assert.equal(institution.location.latitude, 12.3);
  assert.equal(institution.location.longitude, 77.3);
  assert.equal(institution.location.coordinateAccuracy, 'APPROXIMATE');
});

test('Nearby Institutions returns an approximate distance and attribution for a geocoded address', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-only-key';
  const institution = makeTestInstitution();
  mockSavedLocation(institution);
  mock.method(Institution, 'find', () => Promise.resolve([institution]));
  mock.method(NeedModel, 'find', () => ({ sort: async () => [] }));
  mockGeocodingResponses([[
    { properties: { lat: 12.01, lon: 77.01, result_type: 'street', city: 'Fixture City', state: 'Fixture State', rank: { confidence: 0.9 } } },
  ]]);

  const response = await discoverNearbyVerifiedInstitutions({
    query: { lat: 12, lng: 77, radiusKm: 5 },
  });

  assert.equal(response.institutions.length, 1);
  assert.ok((response.institutions[0].distanceKm ?? 0) > 1);
  assert.equal(response.institutions[0].distanceAccuracy, 'APPROXIMATE');
  assert.match(response.institutions[0].distanceLabel, /^\d+(\.\d)? km$/);
  assert.match(response.institutions[0].locationAttribution ?? '', /Geoapify/);
});
