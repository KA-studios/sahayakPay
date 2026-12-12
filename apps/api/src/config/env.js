import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.string().min(1).default('postgres://sahayakpay:sahayakpay@localhost:5432/sahayakpay'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-only-jwt-secret-change-in-production'),
  JWT_ISSUER: z.string().default('sahayakpay-api'),
  JWT_AUDIENCE: z.string().default('sahayakpay-client'),
  INTERNAL_AI_URL: z.string().url().default('http://localhost:8000'),
  INTERNAL_AI_KEY: z.string().default('dev-internal-ai-key'),
  X_ORIGIN_VERIFY: z.string().optional(),
  CORS_ORIGINS: z.string().default('http://localhost:8081,http://localhost:19006,http://127.0.0.1:8081,http://127.0.0.1:19006'),
});

export function loadEnv(source = process.env) {
  return envSchema.parse(source);
}
