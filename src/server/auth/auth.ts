import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { isLocale } from "@/i18n/config";
import { db } from "../db";
import { accounts, authRateLimits, sessions, twoFactors, users, verifications } from "../db/schema";
import { sendEmail } from "../email/mailer";
import { renderEmail } from "../email/templates";
import { env } from "../env";
import { logger } from "../logger";

const e = env();
const isProd = process.env.NODE_ENV === "production";
const googleEnabled = Boolean(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET);

async function mail(to: string, locale: string | null | undefined, template: Parameters<typeof renderEmail>[1], url: string) {
  const content = await renderEmail(locale, template, {}, url);
  await sendEmail({ to, ...content });
}

/**
 * Authentication: Better Auth (email + password with mandatory email verification, optional
 * Google sign-in, TOTP two-factor). Sessions are opaque, server-side, stored in PostgreSQL and
 * carried by an httpOnly, SameSite=Lax, Secure (in production) cookie.
 *
 * Security notes:
 *  - `role`, `banned`, `deletedAt` are NOT accepted from client input (input: false).
 *  - Administrators are provisioned only via `npm run admin:grant` (server-side CLI).
 *  - Banned / deleted users cannot create sessions (databaseHooks.session.create.before).
 *  - Duplicate sign-ups return a generic response (no account enumeration) because email
 *    verification is required.
 */
export const auth = betterAuth({
  appName: "Just Rent It",
  baseURL: e.APP_URL,
  secret: e.BETTER_AUTH_SECRET,
  trustedOrigins: [e.APP_URL],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: verifications,
      twoFactor: twoFactors,
      rateLimit: authRateLimits,
    },
  }),
  user: {
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "user", required: false },
      banned: { type: "boolean", input: false, defaultValue: false, required: false },
      banReason: { type: "string", input: false, required: false },
      accountType: { type: "string", input: true, defaultValue: "customer", required: false },
      locale: { type: "string", input: true, defaultValue: "fr", required: false },
      phone: { type: "string", input: false, required: false },
      deletedAt: { type: "date", input: false, required: false },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    autoSignIn: false,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      await mail(user.email, (user as { locale?: string }).locale, "resetPassword", url);
    },
    onExistingUserSignUp: async ({ user }) => {
      await mail(user.email, (user as { locale?: string }).locale, "existingAccountSignUp", `${e.APP_URL}/fr/auth/sign-in`);
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      await mail(user.email, (user as { locale?: string }).locale, "verifyEmail", url);
    },
  },
  socialProviders: googleEnabled
    ? { google: { clientId: e.GOOGLE_CLIENT_ID, clientSecret: e.GOOGLE_CLIENT_SECRET, prompt: "select_account" } }
    : {},
  account: {
    accountLinking: { enabled: true, trustedProviders: ["google"] },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    // No cookie cache: every request validates the session in the database, so suspensions
    // and revocations take effect immediately.
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: process.env.JRI_DISABLE_AUTH_RATE_LIMIT !== "true",
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60 * 60, max: 5 },
      "/request-password-reset": { window: 60 * 60, max: 5 },
      "/send-verification-email": { window: 60 * 10, max: 3 },
      "/two-factor/*": { window: 60, max: 5 },
      "/verify-password": { window: 60, max: 5 },
      "/change-password": { window: 60 * 10, max: 5 },
    },
  },
  advanced: {
    cookiePrefix: "jri",
    useSecureCookies: isProd,
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: isProd },
    // Only X-Real-IP: the reverse proxy overwrites it with the TCP peer address. The first
    // X-Forwarded-For entry is client-controlled and would let attackers rotate fake IPs to
    // escape the per-IP auth rate limits.
    ipAddress: { ipAddressHeaders: ["x-real-ip"] },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const raw = user as Record<string, unknown>;
          const accountType = raw.accountType === "professional" ? "professional" : "customer";
          const locale = isLocale(raw.locale) ? raw.locale : "fr";
          const name = String(raw.name ?? "").trim().slice(0, 80);
          return { data: { ...user, name: name || "—", accountType, locale, role: "user", banned: false } };
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const [u] = await db
            .select({ banned: users.banned, deletedAt: users.deletedAt })
            .from(users)
            .where(eq(users.id, session.userId))
            .limit(1);
          if (!u || u.banned || u.deletedAt) {
            logger.warn("auth.session_blocked", { userId: session.userId });
            return false;
          }
          return { data: session };
        },
      },
    },
  },
  plugins: [twoFactor({ issuer: "Just Rent It", skipVerificationOnEnable: false }), nextCookies()],
  telemetry: { enabled: false },
});

export type AuthSession = typeof auth.$Infer.Session;
export const isGoogleAuthEnabled = googleEnabled;
