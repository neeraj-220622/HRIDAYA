import http from 'http';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/database';
import { ensureInstitutionIndexes } from './features/institution/i-contribution.service';
import { ensureFoodOfferIndexes } from './features/restaurant/r-food-offer.service';
import { startNeedExpiryScheduler } from './services/needExpiry.service';
import { warmUpOllamaModel } from './features/chatbot/aiProvider.service';
import { createApp } from './app';

let server: http.Server | null = null;
let expirySchedulerHandle: { stop: () => void } | null = null;

async function startServer(): Promise<void> {
  try {
    await connectDatabase();
    await ensureInstitutionIndexes();
    await ensureFoodOfferIndexes();

    const app = createApp();
    expirySchedulerHandle = startNeedExpiryScheduler(60_000);
    server = app.listen(env.PORT, () => {
      console.log(
        `[Server] HRIDAYA backend listening on http://localhost:${env.PORT} (${env.NODE_ENV})`
      );
      console.log(`[Server] CORS enabled for origin: ${env.FRONTEND_URL}`);
      void warmUpOllamaModel();
    });
  } catch {
    console.error('[Server] Startup aborted due to database connection failure.');
    process.exit(1);
  }
}

async function shutdown(signal: string): Promise<void> {
  console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
  if (expirySchedulerHandle) {
    expirySchedulerHandle.stop();
    expirySchedulerHandle = null;
  }
  if (server) {
    await new Promise<void>((resolve) => {
      server?.close(() => resolve());
    });
  }
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

void startServer();
