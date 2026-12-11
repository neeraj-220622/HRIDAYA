import { env } from '../../config/env';
import { connectDatabase, disconnectDatabase } from '../../config/database';
import { seedIsolatedQaAccounts } from './dev-test.service';

async function run(): Promise<void> {
  await connectDatabase(env.DEV_TEST_DB_NAME);
  const res = await seedIsolatedQaAccounts();
  console.log(
    `[QA Seed] Seeded ${res.accounts.length} QA accounts in isolated database "${res.database}":`
  );
  for (const acc of res.accounts) {
    console.log(`  - ${acc.label}: ${acc.email} (${acc.role}, ${acc.verificationState})`);
  }
  await disconnectDatabase();
}

void run().catch(async (error: unknown) => {
  console.error('[QA Seed Failed]', error instanceof Error ? error.message : error);
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
