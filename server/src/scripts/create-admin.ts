import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database';
import { User } from '../models/user.model';
import { INDIAN_PHONE_REGEX } from '../validators/auth.validator';

function readArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function run(): Promise<void> {
  const email = (readArg('--email') ?? process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const password = readArg('--password') ?? process.env.ADMIN_PASSWORD ?? '';
  const name = (readArg('--name') ?? process.env.ADMIN_NAME ?? 'Platform Administrator').trim();
  const phone = (readArg('--phone') ?? process.env.ADMIN_PHONE ?? '9876543210').trim();

  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    console.error('Usage: npm run create-admin -- --email <admin@domain> --password <StrongPass123> [--name <Name>] [--phone <10digits>]');
    process.exit(1);
  }
  if (
    password.length < 8 ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    console.error('Password must be at least 8 characters and include uppercase, lowercase, and a digit.');
    process.exit(1);
  }
  if (!INDIAN_PHONE_REGEX.test(phone)) {
    console.error('Phone must be a valid Indian 10-digit mobile number.');
    process.exit(1);
  }

  await connectDatabase();

  const passwordHash = await bcrypt.hash(password, 10);
  const existing = await User.findOne({ email });

  if (existing) {
    existing.name = name;
    existing.phone = phone;
    existing.passwordHash = passwordHash;
    existing.role = 'ADMIN';
    existing.authProvider = 'LOCAL';
    existing.isActive = true;
    await existing.save();
    console.log(`[Admin Bootstrap] Updated existing account (${existing.email}) with ADMIN role.`);
  } else {
    const created = await User.create({
      name,
      email,
      phone,
      passwordHash,
      authProvider: 'LOCAL',
      role: 'ADMIN',
      isActive: true,
    });
    console.log(`[Admin Bootstrap] Created ADMIN user (${created.email}, id: ${created._id.toString()}).`);
  }

  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('[Admin Bootstrap Error]', err instanceof Error ? err.message : err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
