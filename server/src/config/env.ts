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
  FIELD_OFFICER_URL: z
    .string()
    .trim()
    .url('FIELD_OFFICER_URL must be a valid URL')
    .default('http://localhost:5175'),
  PRIVATE_STORAGE_DIR: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? path.resolve(val) : undefined)),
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
  GEOAPIFY_API_KEY: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  UPLOAD_DIR: z
    .string()
    .trim()
    .optional()
    .transform((val) =>
      val && val.length > 0
        ? path.resolve(val)
        : path.resolve(process.cwd(), 'uploads', 'private')
    ),
  FOOD_MIN_PICKUP_LEAD_MINUTES: z.coerce
    .number()
    .int()
    .min(5)
    .max(720)
    .default(30),
  EMAIL_PROVIDER: z.enum(['auto', 'smtp', 'resend', 'log']).default('auto'),
  EMAIL_FROM: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : 'HRIDAYA <no-reply@hridaya.org>')),
  SUPPORT_EMAIL: z
    .string()
    .trim()
    .email('SUPPORT_EMAIL must be a valid email address')
    .default('Hridayasupport@gmail.com'),
  SMTP_HOST: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z
    .string()
    .trim()
    .optional()
    .transform((val) => val?.toLowerCase() === 'true'),
  SMTP_USER: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  SMTP_PASS: z
    .string()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  RESEND_API_KEY: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  EMAIL_VERIFICATION_TTL_MINUTES: z.coerce
    .number()
    .int()
    .min(1)
    .max(1440)
    .default(15),
  EMAIL_VERIFICATION_COOLDOWN_SECONDS: z.coerce
    .number()
    .int()
    .min(1)
    .max(3600)
    .default(60),
  OLLAMA_BASE_URL: z
    .string()
    .trim()
    .url('OLLAMA_BASE_URL must be a valid URL')
    .default('http://127.0.0.1:11434'),
  OLLAMA_MODEL: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : 'qwen3:4b')),
  OLLAMA_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(120000)
    .default(25000),
  GROQ_API_KEY: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  GROQ_MODEL: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : 'qwen/qwen3-32b')),
  GROQ_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(120000)
    .default(15000),
  MITHI_TTS_URL: z
    .string()
    .trim()
    .url('MITHI_TTS_URL must be a valid URL')
    .default('http://127.0.0.1:8001'),
  MITHI_TTS_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(120000)
    .default(25000),
  DEV_TEST_MODE: z
    .string()
    .trim()
    .optional()
    .transform((val) => val?.toLowerCase() === 'true'),
  DEV_TEST_DB_NAME: z
    .string()
    .trim()
    .default('hridaya_test')
    .refine(
      (name) => name !== 'hridaya_db' && name.length > 0,
      'DEV_TEST_DB_NAME must be isolated from production hridaya_db'
    ),
  DEV_TEST_PASSWORD: z
    .string()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  DEV_TEST_DONOR_EMAIL: z
    .string()
    .trim()
    .email()
    .optional()
    .default('qa.donor@hridaya.test'),
  DEV_TEST_INSTITUTION_EMAIL: z
    .string()
    .trim()
    .email()
    .optional()
    .default('qa.institution@hridaya.test'),
  DEV_TEST_RESTAURANT_EMAIL: z
    .string()
    .trim()
    .email()
    .optional()
    .default('qa.restaurant@hridaya.test'),
  DEV_TEST_PENDING_INSTITUTION_EMAIL: z
    .string()
    .trim()
    .email()
    .optional()
    .default('qa.institution.pending@hridaya.test'),
  DEV_TEST_PENDING_RESTAURANT_EMAIL: z
    .string()
    .trim()
    .email()
    .optional()
    .default('qa.restaurant.pending@hridaya.test'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('; ');
  console.error(`[Config Error] Invalid environment configuration — ${details}`);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production' && parsed.data.DEV_TEST_MODE) {
  console.error(
    '[Config Error] DEV_TEST_MODE cannot be enabled when NODE_ENV=production.'
  );
  process.exit(1);
}

export const env = parsed.data;

export function isDevTestModeEnabled(): boolean {
  return process.env.NODE_ENV === 'development' && env.DEV_TEST_MODE === true;
}
