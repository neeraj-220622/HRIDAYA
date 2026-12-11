import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env';

export const DATABASE_NAME = 'hridaya_db';
export function getTargetDatabaseName(): string {
  return DATABASE_NAME;
}
const FALLBACK_DNS_SERVERS = ['8.8.8.8', '1.1.1.1'];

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

function extractSrvHostname(uri: string): string | null {
  if (!uri.startsWith('mongodb+srv://')) {
    return null;
  }

  try {
    return new URL(uri).hostname || null;
  } catch {
    return null;
  }
}

async function ensureSrvDnsServers(uri: string): Promise<void> {
  const hostname = extractSrvHostname(uri);
  if (!hostname) {
    return;
  }

  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${hostname}`);
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined;
    if (code === 'ECONNREFUSED') {
      dns.setServers(FALLBACK_DNS_SERVERS);
      console.warn(
        `[Database] Node.js DNS server refused SRV lookup; using fallback DNS servers (${FALLBACK_DNS_SERVERS.join(', ')}).`
      );
    }
  }
}

export async function connectDatabase(dbNameOverride?: string): Promise<void> {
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
    const targetDbName = dbNameOverride?.trim() || getTargetDatabaseName();
    await ensureSrvDnsServers(env.MONGODB_URI);
    await mongoose.connect(env.MONGODB_URI, {
      dbName: targetDbName,
      serverSelectionTimeoutMS: 5000,
    });
    hasConnected = true;

    const dbName = mongoose.connection.name || targetDbName;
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
