import mongoose from 'mongoose';
import { env } from './env';

export const DATABASE_NAME = 'hridaya_db';

export type DatabaseStatus = 'Connected' | 'Disconnected' | 'Connecting' | 'Disconnecting';

function sanitizeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? `${error.name}: ${error.message}` : 'Unknown database error';
  // Redact any connection string or embedded credentials if present in driver error messages
  return raw.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[REDACTED_URI]');
}

export function getDatabaseStatus(): DatabaseStatus {
  switch (mongoose.connection.readyState) {
    case 1:
      return 'Connected';
    case 2:
      return 'Connecting';
    case 3:
      return 'Disconnecting';
    case 0:
    default:
      return 'Disconnected';
  }
}

export async function connectDatabase(): Promise<void> {
  mongoose.set('strictQuery', true);
  let hasConnected = false;

  mongoose.connection.on('disconnected', () => {
    if (hasConnected) {
      console.warn('[Database] MongoDB connection lost.');
    }
  });

  mongoose.connection.on('reconnected', () => {
    if (hasConnected) {
      const dbName = mongoose.connection.name || DATABASE_NAME;
      console.log(`[Database] Reconnected to MongoDB Atlas (database: ${dbName}).`);
    }
  });

  mongoose.connection.on('error', (err) => {
    if (hasConnected) {
      console.error(`[Database] MongoDB runtime error: ${sanitizeErrorMessage(err)}`);
    }
  });

  try {
    await mongoose.connect(env.MONGODB_URI, {
      dbName: DATABASE_NAME,
      serverSelectionTimeoutMS: 5000,
    });
    hasConnected = true;

    const dbName = mongoose.connection.name || DATABASE_NAME;
    console.log(`[Database] Connected to MongoDB Atlas (database: ${dbName}).`);
  } catch (error) {
    const safeMessage = sanitizeErrorMessage(error);
    const isAuthError =
      safeMessage.toLowerCase().includes('auth') ||
      safeMessage.toLowerCase().includes('bad auth');

    if (isAuthError) {
      console.error('[Database] MongoDB authentication failed. Verify MONGODB_URI credentials.');
    } else {
      console.error(`[Database] Failed to connect to MongoDB Atlas (${safeMessage}).`);
    }

    throw new Error('Database connection failed');
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
