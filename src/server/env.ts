import "server-only";
import { z } from "zod";

/**
 * Centralised, validated server configuration. Importing this module from client code
 * fails the build (`server-only`), so secrets can never reach the browser bundle.
 */
const boolish = z
  .string()
  .optional()
  .transform((v) => v === "true" || v === "1");

const isProduction = process.env.NODE_ENV === "production";
/**
 * `next build` evaluates server modules to collect page data. Runtime-only production requirements
 * (real SMTP, https APP_URL) are enforced when the server starts, not on the build machine.
 * Values read at build time are never inlined into bundles (only NEXT_PUBLIC_* are).
 */
const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
const secret = (name: string) =>
  z
    .string({ error: `${name} is required` })
    .min(32, `${name} must be at least 32 characters`)
    .refine((v) => !v.startsWith("CHANGE_ME"), `${name} must be changed from the example value`);

const schema = z
  .object({
    APP_URL: z.url().transform((v) => v.replace(/\/$/, "")),
    DATABASE_URL: z.string().min(1),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    BETTER_AUTH_SECRET: secret("BETTER_AUTH_SECRET"),
    GOOGLE_CLIENT_ID: z.string().optional().default(""),
    GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
    FILE_SIGNING_SECRET: secret("FILE_SIGNING_SECRET"),
    ANALYTICS_SALT: z.string().min(16),
    CRON_SECRET: secret("CRON_SECRET"),
    STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
    STORAGE_LOCAL_DIR: z.string().default("./storage"),
    S3_ENDPOINT: z.string().optional().default(""),
    S3_REGION: z.string().optional().default("auto"),
    S3_ACCESS_KEY_ID: z.string().optional().default(""),
    S3_SECRET_ACCESS_KEY: z.string().optional().default(""),
    S3_PUBLIC_BUCKET: z.string().optional().default(""),
    S3_PRIVATE_BUCKET: z.string().optional().default(""),
    NEXT_PUBLIC_MEDIA_BASE_URL: z.string().optional().default(""),
    SMTP_HOST: z.string().optional().default(""),
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_SECURE: boolish,
    SMTP_USER: z.string().optional().default(""),
    SMTP_PASSWORD: z.string().optional().default(""),
    EMAIL_FROM: z.string().default("Just Rent It <no-reply@localhost>"),
    FEATURE_MONETIZATION: boolish,
  })
  .superRefine((env, ctx) => {
    if (env.STORAGE_DRIVER === "s3") {
      for (const key of [
        "S3_ENDPOINT",
        "S3_ACCESS_KEY_ID",
        "S3_SECRET_ACCESS_KEY",
        "S3_PUBLIC_BUCKET",
        "S3_PRIVATE_BUCKET",
        "NEXT_PUBLIC_MEDIA_BASE_URL",
      ] as const) {
        if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: `${key} is required for s3` });
      }
    }
    // JRI_ALLOW_DEV_MAIL / JRI_ALLOW_HTTP exist only to run a production build on a developer
    // machine (smoke and E2E tests). They are refused for any non-local APP_URL.
    const localApp = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.APP_URL);
    if (isProduction && !isBuildPhase && !localApp && (process.env.JRI_ALLOW_DEV_MAIL === "true" || process.env.JRI_ALLOW_HTTP === "true")) {
      ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "JRI_ALLOW_DEV_MAIL / JRI_ALLOW_HTTP are only accepted with a local http APP_URL" });
    }
    if (isProduction && !isBuildPhase && !env.SMTP_HOST && process.env.JRI_ALLOW_DEV_MAIL !== "true") {
      ctx.addIssue({ code: "custom", path: ["SMTP_HOST"], message: "SMTP_HOST is required in production" });
    }
    if (isProduction && !isBuildPhase && !env.APP_URL.startsWith("https://") && process.env.JRI_ALLOW_HTTP !== "true") {
      ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "APP_URL must use https in production" });
    }
  });

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment configuration: ${details}`);
  }
  cached = parsed.data;
  return cached;
}
