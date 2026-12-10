import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env, isDevTestModeEnabled } from '../../config/env';
import { DonorProfile } from '../donor/d-donor-profile.model';
import { AppError } from '../../middleware/error.middleware';
import { Institution } from '../../models/institution.model';
import { Restaurant } from '../../models/restaurant.model';
import { User } from '../../models/user.model';

export interface DevTestAccountDescriptor {
  label: string;
  email: string;
  role: 'DONOR' | 'INSTITUTION_REPRESENTATIVE' | 'RESTAURANT_REPRESENTATIVE';
  verificationState: string;
  operationalAccess: boolean;
}

export function assertDevTestModeGuard(): void {
  if (!isDevTestModeEnabled()) {
    throw new AppError('Endpoint not available', 404);
  }
  const activeDb = mongoose.connection.name || '';
  if (activeDb === 'hridaya_db' || activeDb !== env.DEV_TEST_DB_NAME) {
    throw new AppError(
      `Development test mode blocked because active database (${activeDb || 'disconnected'}) is not isolated test DB (${env.DEV_TEST_DB_NAME}).`,
      403
    );
  }
}

export function getDevTestAccountCatalog(): DevTestAccountDescriptor[] {
  return [
    {
      label: 'QA Donor (Approved / Active)',
      email: env.DEV_TEST_DONOR_EMAIL,
      role: 'DONOR',
      verificationState: 'ACTIVE',
      operationalAccess: true,
    },
    {
      label: 'QA Institution (Approved)',
      email: env.DEV_TEST_INSTITUTION_EMAIL,
      role: 'INSTITUTION_REPRESENTATIVE',
      verificationState: 'APPROVED',
      operationalAccess: true,
    },
    {
      label: 'QA Restaurant (Approved)',
      email: env.DEV_TEST_RESTAURANT_EMAIL,
      role: 'RESTAURANT_REPRESENTATIVE',
      verificationState: 'APPROVED',
      operationalAccess: true,
    },
    {
      label: 'QA Institution (Pending — Blocked Check)',
      email: env.DEV_TEST_PENDING_INSTITUTION_EMAIL,
      role: 'INSTITUTION_REPRESENTATIVE',
      verificationState: 'PENDING',
      operationalAccess: false,
    },
    {
      label: 'QA Restaurant (Submitted — Blocked Check)',
      email: env.DEV_TEST_PENDING_RESTAURANT_EMAIL,
      role: 'RESTAURANT_REPRESENTATIVE',
      verificationState: 'SUBMITTED',
      operationalAccess: false,
    },
  ];
}

export async function seedIsolatedQaAccounts(): Promise<{
  database: string;
  accounts: DevTestAccountDescriptor[];
}> {
  assertDevTestModeGuard();

  const rawPassword = env.DEV_TEST_PASSWORD?.trim();
  if (!rawPassword || rawPassword.length < 8) {
    throw new AppError(
      'DEV_TEST_PASSWORD (at least 8 characters) must be configured in server/.env before seeding QA accounts.',
      400
    );
  }

  const passwordHash = await bcrypt.hash(rawPassword, 10);

  const upsertQaUser = async (params: {
    email: string;
    name: string;
    phone: string;
    role: 'DONOR' | 'INSTITUTION_REPRESENTATIVE' | 'RESTAURANT_REPRESENTATIVE';
  }) => {
    const normalizedEmail = params.email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      existing.name = params.name;
      existing.phone = params.phone;
      existing.passwordHash = passwordHash;
      existing.authProvider = 'LOCAL';
      existing.role = params.role;
      existing.isActive = true;
      await existing.save();
      return existing;
    }

    return User.create({
      name: params.name,
      email: normalizedEmail,
      phone: params.phone,
      passwordHash,
      authProvider: 'LOCAL',
      role: params.role,
      isActive: true,
    });
  };

  // 1. Approved QA Donor
  const donorUser = await upsertQaUser({
    email: env.DEV_TEST_DONOR_EMAIL,
    name: 'QA Individual Donor',
    phone: '9800010001',
    role: 'DONOR',
  });
  await DonorProfile.findOneAndUpdate(
    { userId: donorUser._id },
    {
      $set: {
        userId: donorUser._id,
        name: 'QA Individual Donor',
        onboardingCompleted: true,
        onboardingSkipped: false,
        city: 'Bengaluru',
        area: 'Indiranagar',
      },
    },
    { upsert: true, new: true }
  );

  // 2. Approved QA Institution
  const instApprovedUser = await upsertQaUser({
    email: env.DEV_TEST_INSTITUTION_EMAIL,
    name: 'QA Approved Institution Rep',
    phone: '9800010002',
    role: 'INSTITUTION_REPRESENTATIVE',
  });
  await Institution.findOneAndUpdate(
    { registrationNumber: 'KA/QA/2026/APPROVED01' },
    {
      $set: {
        name: 'QA Hope Children Care',
        institutionType: 'ORPHANAGE',
        registrationNumber: 'KA/QA/2026/APPROVED01',
        description: 'Isolated QA verified orphanage account in hridaya_test.',
        contactEmail: env.DEV_TEST_INSTITUTION_EMAIL,
        contactPhone: '9800010002',
        residentCapacity: 60,
        address: {
          street: '100 QA Cross Rd',
          city: 'Bengaluru',
          district: 'Bengaluru Urban',
          state: 'Karnataka',
          postalCode: '560038',
          country: 'India',
        },
        location: { area: 'Indiranagar' },
        representatives: [instApprovedUser._id],
        representativeProfile: {
          userId: instApprovedUser._id,
          designation: 'Program Director',
          contactPhone: '9800010002',
        },
        declarationAccepted: true,
        verificationStatus: 'APPROVED',
        verificationTracking: {
          visitStatus: 'COMPLETED',
          inspectionReportSubmitted: true,
          finalDecisionAt: new Date(),
        },
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );

  // 3. Pending QA Institution (remains blocked from operational APIs)
  const instPendingUser = await upsertQaUser({
    email: env.DEV_TEST_PENDING_INSTITUTION_EMAIL,
    name: 'QA Pending Institution Rep',
    phone: '9800010003',
    role: 'INSTITUTION_REPRESENTATIVE',
  });
  await Institution.findOneAndUpdate(
    { registrationNumber: 'KA/QA/2026/PENDING02' },
    {
      $set: {
        name: 'QA Pending Care Home',
        institutionType: 'OLD_AGE_HOME',
        registrationNumber: 'KA/QA/2026/PENDING02',
        description: 'Isolated QA pending institution used to verify access controls.',
        contactEmail: env.DEV_TEST_PENDING_INSTITUTION_EMAIL,
        contactPhone: '9800010003',
        residentCapacity: 30,
        address: {
          street: '200 QA Pending Lane',
          city: 'Bengaluru',
          district: 'Bengaluru Urban',
          state: 'Karnataka',
          postalCode: '560001',
          country: 'India',
        },
        location: { area: 'MG Road' },
        representatives: [instPendingUser._id],
        representativeProfile: {
          userId: instPendingUser._id,
          designation: 'Coordinator',
          contactPhone: '9800010003',
        },
        declarationAccepted: true,
        verificationStatus: 'PENDING',
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );

  // 4. Approved QA Restaurant
  const restApprovedUser = await upsertQaUser({
    email: env.DEV_TEST_RESTAURANT_EMAIL,
    name: 'QA Approved Restaurant Owner',
    phone: '9800010004',
    role: 'RESTAURANT_REPRESENTATIVE',
  });
  await Restaurant.findOneAndUpdate(
    { userId: restApprovedUser._id },
    {
      $set: {
        userId: restApprovedUser._id,
        restaurantName: 'QA Annapurna Kitchen',
        businessType: 'Restaurant',
        ownerName: 'QA Approved Restaurant Owner',
        ownerFullName: 'QA Approved Restaurant Owner',
        mobileNumber: '9800010004',
        numberOfOutlets: 1,
        doorNumber: '18',
        street: '12th Main HAL 2nd Stage',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        pinCode: '560008',
        fssaiNumber: '88776655443321',
        fssaiCategory: 'State Licence',
        fssaiCertificateDocumentId: 'qa_doc_fssai_approved',
        ownerIdentityDocumentId: 'qa_doc_id_approved',
        applicationStatus: 'APPROVED',
        reviewedAt: new Date(),
      },
    },
    { upsert: true, new: true }
  );

  // 5. Pending QA Restaurant (remains blocked from operational APIs)
  const restPendingUser = await upsertQaUser({
    email: env.DEV_TEST_PENDING_RESTAURANT_EMAIL,
    name: 'QA Pending Restaurant Owner',
    phone: '9800010005',
    role: 'RESTAURANT_REPRESENTATIVE',
  });
  await Restaurant.findOneAndUpdate(
    { userId: restPendingUser._id },
    {
      $set: {
        userId: restPendingUser._id,
        restaurantName: 'QA Pending Bistro',
        businessType: 'Café',
        ownerName: 'QA Pending Restaurant Owner',
        ownerFullName: 'QA Pending Restaurant Owner',
        mobileNumber: '9800010005',
        numberOfOutlets: 1,
        doorNumber: '24',
        street: 'Church Street',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        pinCode: '560001',
        fssaiNumber: '88776655443322',
        fssaiCategory: 'Basic Registration',
        fssaiCertificateDocumentId: 'qa_doc_fssai_pending',
        ownerIdentityDocumentId: 'qa_doc_id_pending',
        applicationStatus: 'SUBMITTED',
      },
    },
    { upsert: true, new: true }
  );

  return {
    database: mongoose.connection.name || env.DEV_TEST_DB_NAME,
    accounts: getDevTestAccountCatalog(),
  };
}
