import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  PORT: z.coerce.number().int().positive().default(4300),
  /** `blob` on Vercel, where there's no disk that outlives a request. */
  FILE_STORAGE: z.enum(['disk', 'blob']).default('disk'),
  UPLOAD_DIR: z.string().default('./uploads'),
  /** Set on the public demo: Vercel Cron sends it when it calls the nightly reset. */
  CRON_SECRET: z.string().min(16).optional(),
  /** Public demo: a visitor without a session is logged in as the demo member. */
  DEMO_MODE: z.stringbool().default(false),
  /** Built client to serve in production, so the app and the API share one origin. */
  CLIENT_DIST: z.string().optional(),
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment:\n  ${problems.join('\n  ')}`);
  }
  return result.data;
}
