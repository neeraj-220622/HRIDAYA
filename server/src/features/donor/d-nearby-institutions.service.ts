import mongoose from 'mongoose';
import { AppError } from '../../middleware/error.middleware';
import { Institution } from '../../models/institution.model';
import {
  calculateHaversineDistanceKm,
  formatDistanceLabel,
  isValidCoordinates,
  normalizeCoordinates,
  type Coordinates,
} from '../../services/location.service';
import { expireOverdueNeeds } from '../../services/needExpiry.service';
import { NeedModel } from '../institution/i-need.model';
import {
  escapeRegex,
  getUnallocatedNeedQuantity,
  isNeedExpiredAt,
  resolveDonorCoordinates,
  serializeNeed,
  type ApprovedInstitutionSummary,
} from './d-donor.service';
import { resolveMissingInstitutionCoordinates } from './d-institution-location.service';
import {
  DEFAULT_NEARBY_RADIUS_KM,
  MAX_NEARBY_RADIUS_KM,
  type NearbyInstitutionsQueryInput,
  type NearbyRadiusKm,
} from './d-donor.validator';

export type NearbyInstitutionNeedSummary = ReturnType<typeof serializeNeed>;

export interface NearbyInstitutionDto {
  id: string;
  name: string;
  institutionType: 'ORPHANAGE' | 'OLD_AGE_HOME';
  area: string;
  city: string;
  district: string;
  state: string;
  distanceKm: number | null;
  distanceLabel: string;
  distanceAccuracy: 'EXACT' | 'APPROXIMATE' | null;
  locationAttribution: string | null;
  location: Coordinates | null;
  verified: true;
  openNeedsCount: number;
  openNeeds: NearbyInstitutionNeedSummary[];
}

export interface NearbyInstitutionsResponseDto {
  donorLocation: Coordinates | null;
  radiusKm: NearbyRadiusKm;
  searchMode: 'COORDINATES' | 'LOCALITY';
  searchQuery: string | null;
  institutions: NearbyInstitutionDto[];
}

export async function discoverNearbyVerifiedInstitutions(params: {
  userId?: string;
  requesterRole?: string;
  query: NearbyInstitutionsQueryInput;
}): Promise<NearbyInstitutionsResponseDto> {
  const { userId, requesterRole, query } = params;

  const radiusKm = (
    query.radiusKm <= MAX_NEARBY_RADIUS_KM
      ? query.radiusKm
      : DEFAULT_NEARBY_RADIUS_KM
  ) as NearbyRadiusKm;

  const localityTerm = query.search?.trim() || '';
  const hasExplicitCoords =
    query.lat !== undefined && query.lng !== undefined;
  const explicitCoords = hasExplicitCoords
    ? normalizeCoordinates(query.lat, query.lng)
    : null;

  if (hasExplicitCoords && !explicitCoords) {
    throw new AppError(
      'Valid latitude and longitude coordinates are required',
      400,
      'INVALID_COORDINATES'
    );
  }

  const storedCoords =
    explicitCoords ??
    (await resolveDonorCoordinates(userId, undefined, requesterRole));

  // Manual locality mode activates whenever an explicit locality query is supplied
  // without explicit GPS coordinates overriding it; otherwise require valid coordinates.
  const isLocalityMode = Boolean(localityTerm && !explicitCoords);

  if (isLocalityMode && localityTerm.length < 2) {
    throw new AppError(
      'Enter at least 2 characters to search by locality or city',
      400,
      'NEARBY_SEARCH_TOO_SHORT'
    );
  }

  if (!isLocalityMode && !storedCoords) {
    throw new AppError(
      'Location permission or a locality search is required to discover verified institutions',
      400,
      'NEARBY_SEARCH_INPUT_REQUIRED'
    );
  }

  if (mongoose.connection.readyState === 1) {
    await expireOverdueNeeds().catch(() => undefined);
  }

  const baseFilter: Record<string, unknown> = {
    verificationStatus: 'APPROVED',
    isActive: true,
    ...(query.institutionType ? { institutionType: query.institutionType } : {}),
  };

  let matchedInstitutions: Array<{
    doc: ApprovedInstitutionSummary;
    distanceKm: number | null;
  }> = [];

  if (isLocalityMode) {
    const pattern = new RegExp(escapeRegex(localityTerm), 'i');
    const localityFilter: Record<string, unknown> = {
      ...baseFilter,
      $or: [
        { 'location.area': pattern },
        { 'address.city': pattern },
        { 'address.district': pattern },
        { 'address.state': pattern },
        { name: pattern },
      ],
    };

    const candidates = (await Institution.find(localityFilter).sort({
      createdAt: -1,
    })) as unknown as ApprovedInstitutionSummary[];
    await resolveMissingInstitutionCoordinates(candidates);

    matchedInstitutions = candidates
      .map((doc) => {
        const instCoords = normalizeCoordinates(
          doc.location?.latitude,
          doc.location?.longitude
        );
        const distanceKm =
          storedCoords && instCoords
            ? calculateHaversineDistanceKm(storedCoords, instCoords)
            : null;
        return { doc, distanceKm };
      })
      .sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
        return a.doc.name.localeCompare(b.doc.name);
      });
  } else {
    const activeOrigin = explicitCoords ?? storedCoords!;
    const unresolvedCandidates = (await Institution.find({
      ...baseFilter,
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
    })) as unknown as ApprovedInstitutionSummary[];
    await resolveMissingInstitutionCoordinates(unresolvedCandidates);
    const deduped = new Map<
      string,
      { doc: ApprovedInstitutionSummary; distanceKm: number }
    >();

    // Use MongoDB 2dsphere $geoNear index on geoLocation when DB is connected
    if (
      mongoose.connection.readyState === 1 &&
      typeof Institution.aggregate === 'function'
    ) {
      const geoResults = (await Institution.aggregate([
        {
          $geoNear: {
            near: {
              type: 'Point',
              coordinates: [activeOrigin.longitude, activeOrigin.latitude],
            },
            distanceField: 'geoDistanceMeters',
            maxDistance: radiusKm * 1000,
            spherical: true,
            query: baseFilter,
          },
        },
        { $sort: { geoDistanceMeters: 1 } },
      ])) as Array<ApprovedInstitutionSummary & { geoDistanceMeters?: number }>;

      for (const inst of geoResults) {
        const instCoords = normalizeCoordinates(
          inst.location?.latitude,
          inst.location?.longitude
        );
        if (!instCoords) continue;
        const computedKm = calculateHaversineDistanceKm(activeOrigin, instCoords);
        if (computedKm !== null && computedKm <= radiusKm) {
          deduped.set(inst._id.toString(), {
            doc: inst,
            distanceKm: computedKm,
          });
        }
      }
    }

    // Fallback check for institutions that have location.latitude/longitude without backfilled geoLocation yet
    const coordCandidates = (await Institution.find({
      ...baseFilter,
      'location.latitude': { $type: 'number' },
      'location.longitude': { $type: 'number' },
    })) as unknown as ApprovedInstitutionSummary[];

    for (const inst of coordCandidates) {
      const idKey = inst._id.toString();
      if (deduped.has(idKey)) continue;
      const instCoords = normalizeCoordinates(
        inst.location?.latitude,
        inst.location?.longitude
      );
      if (!instCoords) continue;
      const distanceKm = calculateHaversineDistanceKm(activeOrigin, instCoords);
      if (distanceKm !== null && distanceKm <= radiusKm) {
        deduped.set(idKey, { doc: inst, distanceKm });
      }
    }

    matchedInstitutions = Array.from(deduped.values()).sort(
      (a, b) => a.distanceKm - b.distanceKm
    );
  }

  const matchedIds = matchedInstitutions.map((m) => m.doc._id);
  const instMap = new Map<string, ApprovedInstitutionSummary>();
  for (const item of matchedInstitutions) {
    instMap.set(item.doc._id.toString(), item.doc);
  }

  const activeNeedDocs =
    matchedIds.length > 0
      ? await NeedModel.find({
          status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
          remainingQuantity: { $gt: 0 },
          institutionId: { $in: matchedIds },
          requestAudience: { $ne: 'SPECIFIC_RESTAURANT' },
        }).sort({ createdAt: -1 })
      : [];

  const needsByInstitution = new Map<string, NearbyInstitutionNeedSummary[]>();
  const distanceOriginForNeeds = explicitCoords ?? storedCoords ?? null;

  for (const needDoc of activeNeedDocs) {
    if (isNeedExpiredAt(needDoc) || getUnallocatedNeedQuantity(needDoc) <= 0) {
      continue;
    }

    const instSummary = instMap.get(needDoc.institutionId.toString());
    const serialized = serializeNeed(
      needDoc,
      instSummary,
      distanceOriginForNeeds
    );

    if (serialized.status !== 'OPEN' || serialized.remainingQuantity <= 0) {
      continue;
    }

    const instId = serialized.institutionId;
    const bucket = needsByInstitution.get(instId) ?? [];
    bucket.push(serialized);
    needsByInstitution.set(instId, bucket);
  }

  const serializedInstitutions: NearbyInstitutionDto[] = matchedInstitutions.map(
    ({ doc, distanceKm }) => {
      const id = doc._id.toString();
      const validCoords = isValidCoordinates(
        doc.location?.latitude,
        doc.location?.longitude
      )
        ? {
            latitude: doc.location!.latitude!,
            longitude: doc.location!.longitude!,
          }
        : null;
      const openNeeds = needsByInstitution.get(id) ?? [];

      return {
        id,
        name: doc.name,
        institutionType: doc.institutionType,
        area:
          doc.location?.area?.trim() ||
          doc.address?.district?.trim() ||
          doc.address?.city?.trim() ||
          'Community Area',
        city: doc.address?.city?.trim() || doc.address?.district?.trim() || '',
        district:
          doc.address?.district?.trim() || doc.address?.city?.trim() || '',
        state: doc.address?.state?.trim() || '',
        distanceKm,
        distanceLabel: formatDistanceLabel(distanceKm),
        distanceAccuracy: distanceKm === null
          ? null
          : doc.location?.coordinateAccuracy ?? 'EXACT',
        locationAttribution: doc.location?.coordinateAttribution ?? null,
        location: validCoords,
        verified: true,
        openNeedsCount: openNeeds.length,
        openNeeds,
      };
    }
  );

  return {
    donorLocation: explicitCoords ?? storedCoords ?? null,
    radiusKm,
    searchMode: isLocalityMode ? 'LOCALITY' : 'COORDINATES',
    searchQuery: isLocalityMode ? localityTerm : null,
    institutions: serializedInstitutions,
  };
}
