import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database';
import { env } from '../config/env';
import { User } from '../models/user.model';

const BCRYPT_SALT_ROUNDS = 10;
const TEST_OFFICER_EMAIL = 'field.officer.test@hridaya.local';
const TEST_OFFICER_PASSWORD = 'HridayaTest@2026';

async function seedFieldOfficer(): Promise<void> {
  if (process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production') {
    console.error('[Seed] Refusing to run development seed script in production.');
    process.exit(1);
  }

  await connectDatabase();

  try {
    const existing = await User.findOne({ email: TEST_OFFICER_EMAIL }).select('name email role isActive');
    if (existing) {
      console.log(
        `[Seed] Development Field Officer account already exists: ${existing.email} (role: ${existing.role}, active: ${existing.isActive}).`
      );
      return;
    }

    const passwordHash = await bcrypt.hash(TEST_OFFICER_PASSWORD, BCRYPT_SALT_ROUNDS);

    const created = await User.create({
      name: 'Field Officer Test',
      email: TEST_OFFICER_EMAIL,
      phone: '9000000001',
      passwordHash,
      authProvider: 'LOCAL',
      role: 'VERIFICATION_OFFICER',
      isActive: true,
    });

    console.log(
      `[Seed] Created development Field Officer account: ${created.email} (role: ${created.role}, active: ${created.isActive}).`
    );
  } finally {
    await mongoose.disconnect();
  }
}

seedFieldOfficer().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(`[Seed] Failed to seed Field Officer account: ${message}`);
  process.exit(1);
});
