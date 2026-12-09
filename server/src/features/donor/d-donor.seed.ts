import { Institution } from '../../models/institution.model';
import { DonorCommunity } from './d-community.model';
import { CommunityDrive } from './d-drive.model';
import { DonorNeed } from './d-need.model';

let seedPromise: Promise<void> | null = null;

/**
 * Ensures initial verified institutions, needs, communities, and drives exist
 * in MongoDB when collections are empty. Safe and idempotent across restarts.
 */
export async function ensureDonorCatalogSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    const existingInstCount = await Institution.countDocuments({
      verificationStatus: 'APPROVED',
      isActive: true,
    });

    let sunriseId;
    let sevaId;
    let hopeId;

    if (existingInstCount === 0) {
      const createdInsts = await Institution.insertMany([
        {
          name: 'Sunrise Children Home',
          institutionType: 'ORPHANAGE',
          description:
            'Residential care home supporting 45 school-going children with nutrition and education.',
          contactEmail: 'care@sunrisechildren.example.org',
          contactPhone: '+91-9876500101',
          address: {
            street: '12th Main Road',
            city: 'Bengaluru',
            state: 'Karnataka',
            postalCode: '560038',
            country: 'India',
          },
          location: { area: 'Indiranagar', latitude: 12.9716, longitude: 77.6412 },
          verificationStatus: 'APPROVED',
          isActive: true,
        },
        {
          name: 'Seva Old Age Home',
          institutionType: 'OLD_AGE_HOME',
          description:
            'Assisted living and daily care sanctuary for 28 senior citizens.',
          contactEmail: 'contact@sevaoldage.example.org',
          contactPhone: '+91-9876500102',
          address: {
            street: '4th Block East',
            city: 'Bengaluru',
            state: 'Karnataka',
            postalCode: '560011',
            country: 'India',
          },
          location: { area: 'Jayanagar', latitude: 12.925, longitude: 77.5938 },
          verificationStatus: 'APPROVED',
          isActive: true,
        },
        {
          name: 'Hope Child Care Center',
          institutionType: 'ORPHANAGE',
          description:
            'Safe learning and residential home caring for 60 children in Koramangala.',
          contactEmail: 'hello@hopechildcare.example.org',
          contactPhone: '+91-9876500103',
          address: {
            street: '80 Feet Road, 4th Block',
            city: 'Bengaluru',
            state: 'Karnataka',
            postalCode: '560034',
            country: 'India',
          },
          location: { area: 'Koramangala', latitude: 12.9352, longitude: 77.6245 },
          verificationStatus: 'APPROVED',
          isActive: true,
        },
      ]);

      sunriseId = createdInsts[0]._id;
      sevaId = createdInsts[1]._id;
      hopeId = createdInsts[2]._id;
    } else {
      const approvedInsts = await Institution.find({
        verificationStatus: 'APPROVED',
        isActive: true,
      })
        .sort({ createdAt: 1 })
        .limit(3);
      sunriseId = approvedInsts[0]?._id;
      sevaId = approvedInsts[1]?._id ?? approvedInsts[0]?._id;
      hopeId = approvedInsts[2]?._id ?? approvedInsts[0]?._id;
    }

    const needCount = await DonorNeed.countDocuments();
    if (needCount === 0 && sunriseId && sevaId && hopeId) {
      await DonorNeed.insertMany([
        {
          institutionId: sunriseId,
          institutionName: 'Sunrise Children Home',
          institutionType: 'ORPHANAGE',
          city: 'Bengaluru',
          area: 'Indiranagar',
          distanceKm: 2.4,
          title: 'School Stationery & Notebooks',
          category: 'Education & Stationery',
          description:
            'Ruled notebooks, pens, pencils, and geometry sets for 45 school-going children ahead of the new academic term.',
          urgency: 'HIGH',
          unit: 'items',
          requiredQuantity: 100,
          remainingQuantity: 45,
          status: 'OPEN',
          occasionTag: 'Celebrate with Purpose',
          isActive: true,
        },
        {
          institutionId: sunriseId,
          institutionName: 'Sunrise Children Home',
          institutionType: 'ORPHANAGE',
          city: 'Bengaluru',
          area: 'Indiranagar',
          distanceKm: 2.4,
          title: 'Monthly Rice & Lentil Pantry Pack',
          category: 'Groceries & Staples',
          description:
            'Essential dry rations (sona masoori rice, toor dal, and cooking oil) to sustain daily meals.',
          urgency: 'CRITICAL',
          unit: 'kg',
          requiredQuantity: 120,
          remainingQuantity: 70,
          status: 'OPEN',
          isActive: true,
        },
        {
          institutionId: sevaId,
          institutionName: 'Seva Old Age Home',
          institutionType: 'OLD_AGE_HOME',
          city: 'Bengaluru',
          area: 'Jayanagar',
          distanceKm: 4.8,
          title: 'Winter Cotton Blankets & Warm Shawls',
          category: 'Clothing & Bedding',
          description:
            'Breathable heavyweight cotton blankets and warm shawls for 28 senior residents.',
          urgency: 'HIGH',
          unit: 'items',
          requiredQuantity: 60,
          remainingQuantity: 24,
          status: 'OPEN',
          isActive: true,
        },
        {
          institutionId: hopeId,
          institutionName: 'Hope Child Care Center',
          institutionType: 'ORPHANAGE',
          city: 'Bengaluru',
          area: 'Koramangala',
          distanceKm: 8.1,
          title: 'Daily Hygiene & First-Aid Essentials',
          category: 'Health & Hygiene',
          description:
            'Personal care packs, antiseptic wipes, and everyday hygiene essentials for children.',
          urgency: 'MEDIUM',
          unit: 'packs',
          requiredQuantity: 50,
          remainingQuantity: 18,
          status: 'OPEN',
          isActive: true,
        },
      ]);
    }

    const communityCount = await DonorCommunity.countDocuments();
    if (communityCount === 0 && sunriseId) {
      const createdCommunities = await DonorCommunity.insertMany([
        {
          name: 'Indiranagar Campus Community',
          area: 'Indiranagar',
          city: 'Bengaluru',
          description:
            'Neighbourhood volunteers and residents coordinating seasonal clothing, stationery, and pantry drives for verified local care homes.',
          creatorName: 'Ananya Sharma',
          members: [
            {
              name: 'Ananya Sharma',
              role: 'CREATOR',
              status: 'ACTIVE',
              joinedAtLabel: 'Joined 3 months ago',
            },
            {
              name: 'Rohan Kulkarni',
              role: 'MEMBER',
              status: 'ACTIVE',
              joinedAtLabel: 'Joined 1 month ago',
            },
          ],
          activities: [
            {
              actorName: 'Ananya Sharma',
              summary: 'Launched Winter Essentials Drive for Sunrise Children Home',
              timestampLabel: 'Recently',
            },
          ],
          isActive: true,
        },
        {
          name: 'Jayanagar Elder Support Guild',
          area: 'Jayanagar',
          city: 'Bengaluru',
          description:
            'Focused on elder-care essentials, health kits, and festive celebrations at senior homes.',
          creatorName: 'Dr. Kavitha Rao',
          members: [
            {
              name: 'Dr. Kavitha Rao',
              role: 'CREATOR',
              status: 'ACTIVE',
              joinedAtLabel: 'Joined 6 months ago',
            },
            {
              name: 'Suresh Hegde',
              role: 'MEMBER',
              status: 'ACTIVE',
              joinedAtLabel: 'Joined 2 months ago',
            },
          ],
          activities: [
            {
              actorName: 'Dr. Kavitha Rao',
              summary: 'Created Jayanagar Elder Support Guild',
              timestampLabel: '6 months ago',
            },
          ],
          isActive: true,
        },
      ]);

      const driveCount = await CommunityDrive.countDocuments();
      if (driveCount === 0 && createdCommunities[0]) {
        await CommunityDrive.create({
          title: 'Winter Essentials Drive',
          communityId: createdCommunities[0]._id,
          communityName: createdCommunities[0].name,
          description:
            'Collecting clean warm clothes, blankets, and daily essentials for children.',
          collectionPeriod: '20 Jan – 26 Jan',
          collectionLocation: 'Community Hall Block A, Indiranagar',
          itemCategories: ['Clothing', 'Blankets'],
          additionalNotes: 'Clean and gently usable or new items only.',
          targetInstitutionId: sunriseId,
          targetInstitutionName: 'Sunrise Children Home',
          collectedItems: 144,
          targetItems: 200,
          status: 'ONGOING',
        });
      }
    }
  })().catch((err) => {
    seedPromise = null;
    throw err;
  });

  return seedPromise;
}
