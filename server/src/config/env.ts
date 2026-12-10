import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const serverEnvPath = path.resolve(__dirname, '../../.env');
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
} else {
  dotenv.config();
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z
    .string({ required_error: 'MONGODB_URI is required' })
    .trim()
    .min(1, 'MONGODB_URI cannot be empty')
    .refine(
      (uri) => uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://'),
      'MONGODB_URI must be a valid MongoDB connection URI (mongodb:// or mongodb+srv://)'
    ),
  FRONTEND_URL: z
    .string()
    .trim()
    .url('FRONTEND_URL must be a valid URL')
    .default('http://localhost:5173'),
  ADMIN_PORTAL_URL: z
    .string()
    .trim()
    .url('ADMIN_PORTAL_URL must be a valid URL')
    .default('http://localhost:5174'),
  PRIVATE_STORAGE_DIR: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  JWT_SECRET: z
    .string({ required_error: 'JWT_SECRET is required' })
    .trim()
    .min(32, 'JWT_SECRET must be at least 32 characters long'),
  JWT_EXPIRES_IN: z
    .string()
    .trim()
    .min(1, 'JWT_EXPIRES_IN cannot be empty')
    .default('1d'),
  GOOGLE_CLIENT_ID: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('; ');
  console.error(`[Config Error] Invalid environment configuration — ${details}`);
  process.exit(1);
}

export const env = parsed.data;
