"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import QRCode from "qrcode";
import { isLocale, type Locale } from "@/i18n/config";
import type { ActionState } from "@/lib/action-state";
import { parseForm, runAction } from "@/server/actions/run";
import { auth } from "@/server/auth/auth";
import { getViewer, loadBusinessForUser, requireViewerForAction } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { AppError, type ErrorCode } from "@/server/errors";
import { clientIp } from "@/server/http/client-ip";
import { logger } from "@/server/logger";
import { enforceRateLimit } from "@/server/rate-limit";
import {
  changePasswordSchema,
  emailOnlySchema,
  passwordOnlySchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  totpCodeSchema,
} from "@/server/validation";

/**
 * Authentication Server Actions. They call Better Auth's server API directly (cookies are set by
 * the `nextCookies` plugin). Because direct API calls bypass Better Auth's HTTP rate limiter, each
 * action enforces its own limits per IP and per account. Error responses are generic so they do
 * not reveal whether an email is registered.
 */

const AUTH_CODE_MAP: Record<string, ErrorCode> = {
  INVALID_EMAIL_OR_PASSWORD: "invalid_credentials",
  INVALID_EMAIL: "invalid_credentials",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "invalid_credentials",
  EMAIL_NOT_VERIFIED: "email_not_verified",
  FAILED_TO_CREATE_SESSION: "account_unavailable",
  INVALID_CODE: "invalid_code",
  INVALID_BACKUP_CODE: "invalid_code",
  OTP_HAS_EXPIRED: "invalid_code",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "too_many_attempts",
  ACCOUNT_TEMPORARILY_LOCKED: "too_many_attempts",
  INVALID_TWO_FACTOR_COOKIE: "two_factor_expired",
  INVALID_PASSWORD: "invalid_password",
  INVALID_TOKEN: "invalid_token",
  PASSWORD_TOO_SHORT: "password_weak",
  PASSWORD_TOO_LONG: "password_weak",
  TOTP_NOT_ENABLED: "invalid_code",
};

/** Converts Better Auth API errors to application error codes (never leaks internal messages). */
async function callAuth<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof APIError) {
      const code = (err.body as { code?: string } | undefined)?.code ?? "";
      const mapped = AUTH_CODE_MAP[code];
      if (mapped) throw new AppError(mapped);
      if (err.status === "TOO_MANY_REQUESTS") throw new AppError("rate_limited");
      if (err.status === "UNAUTHORIZED") throw new AppError("unauthenticated");
      logger.warn("auth.api_error", { code, status: String(err.status) });
      throw new AppError("unexpected");
    }
    throw err;
  }
}

async function currentLocale(form?: FormData): Promise<Locale> {
  const fromForm = form?.get("locale");
  if (isLocale(fromForm)) return fromForm;
  const l = await getLocale();
  return isLocale(l) ? l : "fr";
}

/** Strips the locale-prefixed path so it can be re-prefixed safely. */
function localized(locale: Locale, path: string) {
  return path.startsWith(`/${locale}/`) || path === `/${locale}` ? path : `/${locale}${path}`;
}

async function landingFor(userId: string, locale: Locale) {
  const membership = await loadBusinessForUser(userId);
  return membership ? `/${locale}/pro` : `/${locale}/account`;
}

// --- Sign in --------------------------------------------------------------------------

export async function signInAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await currentLocale(form);
  let destination: string | null = null;
  const result = await runAction(async () => {
    const input = parseForm(signInSchema, form);
    const ip = await clientIp();
    await enforceRateLimit("signInIp", ip);
    await enforceRateLimit("signInAccount", input.email);
    const res = await callAuth(async () =>
      auth.api.signInEmail({
        body: { email: input.email, password: input.password, rememberMe: true, callbackURL: `/${locale}/auth/verified` },
        headers: await headers(),
      }),
    );
    const nextQs = input.next ? `?next=${encodeURIComponent(input.next)}` : "";
    if ("twoFactorRedirect" in res && res.twoFactorRedirect) {
      destination = `/${locale}/auth/two-factor${nextQs}`;
      return;
    }
    const userId = "user" in res && res.user ? res.user.id : null;
    destination = input.next ? localized(locale, input.next) : userId ? await landingFor(userId, locale) : `/${locale}`;
  });
  if (result?.ok && destination) redirect(destination);
  return result;
}

export async function verifyTwoFactorAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await currentLocale(form);
  let destination: string | null = null;
  const result = await runAction(async () => {
    const input = parseForm(totpCodeSchema, form);
    await enforceRateLimit("twoFactorIp", await clientIp());
    const h = await headers();
    const res = await callAuth(async () =>
      input.method === "backup"
        ? auth.api.verifyBackupCode({ body: { code: input.code, trustDevice: input.trustDevice }, headers: h })
        : auth.api.verifyTOTP({ body: { code: input.code, trustDevice: input.trustDevice }, headers: h }),
    );
    const userId = (res as { user?: { id: string } }).user?.id;
    destination = input.next ? localized(locale, input.next) : userId ? await landingFor(userId, locale) : `/${locale}/account`;
  });
  if (result?.ok && destination) redirect(destination);
  return result;
}

// --- Sign up / verification -------------------------------------------------------------

export async function signUpAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await currentLocale(form);
  return runAction(async () => {
    const input = parseForm(signUpSchema, form);
    await enforceRateLimit("signUpIp", await clientIp());
    // Better Auth returns a generic success for an already-registered email (and emails the
    // owner instead), so the response never reveals whether an account exists.
    await callAuth(async () =>
      auth.api.signUpEmail({
        body: {
          name: input.name,
          email: input.email,
          password: input.password,
          accountType: input.accountType,
          locale,
          callbackURL: input.accountType === "professional" ? `/${locale}/pro/onboarding` : `/${locale}/auth/verified`,
        },
        headers: await headers(),
      }),
    );
    return { message: "signUpCheckEmail" };
  });
}

export async function resendVerificationAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await currentLocale(form);
  return runAction(async () => {
    const input = parseForm(emailOnlySchema, form);
    await enforceRateLimit("verificationEmail", input.email);
    await enforceRateLimit("passwordResetIp", await clientIp());
    try {
      await auth.api.sendVerificationEmail({ body: { email: input.email, callbackURL: `/${locale}/auth/verified` }, headers: await headers() });
    } catch (err) {
      // Swallow: identical response whether or not the address exists / is already verified.
      if (!(err instanceof APIError)) throw err;
    }
    return { message: "verificationSent" };
  });
}

// --- Password reset ------------------------------------------------------------------------

export async function requestPasswordResetAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await currentLocale(form);
  return runAction(async () => {
    const input = parseForm(emailOnlySchema, form);
    await enforceRateLimit("passwordResetIp", await clientIp());
    await enforceRateLimit("passwordResetAccount", input.email);
    try {
      await auth.api.requestPasswordReset({ body: { email: input.email, redirectTo: `/${locale}/auth/reset-password` }, headers: await headers() });
    } catch (err) {
      if (!(err instanceof APIError)) throw err;
    }
    return { message: "resetEmailSent" };
  });
}

export async function resetPasswordAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await currentLocale(form);
  const result = await runAction(async () => {
    const input = parseForm(resetPasswordSchema, form);
    await enforceRateLimit("passwordResetIp", await clientIp());
    await callAuth(async () => auth.api.resetPassword({ body: { token: input.token, newPassword: input.password }, headers: await headers() }));
  });
  if (result?.ok) redirect(`/${locale}/auth/sign-in?reset=1`);
  return result;
}

// --- Signed-in security settings ---------------------------------------------------------

/**
 * Password change and 2FA (de)activation rotate the session token. Re-rendering inside the same
 * request would still see the old (now deleted) cookie and bounce the user, so these actions
 * end with a redirect: a fresh request that carries the new session cookie.
 */
async function securityRedirect(form: FormData, result: ActionState, done: "password" | "twofa-on" | "twofa-off") {
  if (result?.ok) redirect(`/${await currentLocale(form)}/account/security?done=${done}`);
  return result;
}

export async function changePasswordAction(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(changePasswordSchema, form);
    await enforceRateLimit("passwordChange", viewer.id);
    await callAuth(async () =>
      auth.api.changePassword({
        body: { currentPassword: input.currentPassword, newPassword: input.password, revokeOtherSessions: true },
        headers: await headers(),
      }),
    );
    await audit({ actorId: viewer.id, actorRole: viewer.role === "admin" ? "admin" : "customer", action: "account.password_changed", targetType: "user", targetId: viewer.id });
    return { message: "passwordChanged" };
  });
  return securityRedirect(form, result, "password");
}

/** Step 1 of 2FA enrolment: verifies the password and returns the TOTP secret as a QR code. */
export async function startTwoFactorAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(passwordOnlySchema, form);
    await enforceRateLimit("passwordChange", viewer.id);
    const res = await callAuth(async () => auth.api.enableTwoFactor({ body: { password: input.password }, headers: await headers() }));
    const totpURI = "totpURI" in res ? (res.totpURI ?? "") : "";
    const backupCodes = "backupCodes" in res ? (res.backupCodes ?? []) : [];
    const qr = totpURI ? await QRCode.toDataURL(totpURI, { margin: 1, width: 220, errorCorrectionLevel: "M" }) : "";
    const secret = totpURI ? (new URL(totpURI).searchParams.get("secret") ?? "") : "";
    return { data: { qr, secret, backupCodes: backupCodes.join(" ") } };
  });
}

/** Step 2: the first valid code activates 2FA (twoFactorEnabled = true). */
export async function confirmTwoFactorAction(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(totpCodeSchema, form);
    await enforceRateLimit("twoFactorIp", viewer.id);
    await callAuth(async () => auth.api.verifyTOTP({ body: { code: input.code }, headers: await headers() }));
    await audit({ actorId: viewer.id, actorRole: viewer.role === "admin" ? "admin" : "customer", action: "account.two_factor_enabled", targetType: "user", targetId: viewer.id });
    return { message: "twoFactorEnabled" };
  });
  return securityRedirect(form, result, "twofa-on");
}

export async function disableTwoFactorAction(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(passwordOnlySchema, form);
    await enforceRateLimit("passwordChange", viewer.id);
    await callAuth(async () => auth.api.disableTwoFactor({ body: { password: input.password }, headers: await headers() }));
    await audit({ actorId: viewer.id, actorRole: viewer.role === "admin" ? "admin" : "customer", action: "account.two_factor_disabled", targetType: "user", targetId: viewer.id });
    return { message: "twoFactorDisabled" };
  });
  return securityRedirect(form, result, "twofa-off");
}

export async function signOutAction() {
  const locale = await currentLocale();
  if (await getViewer()) {
    await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  }
  redirect(`/${locale}`);
}

export async function revokeOtherSessionsAction(_: ActionState): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    await callAuth(async () => auth.api.revokeOtherSessions({ headers: await headers() }));
    await audit({ actorId: viewer.id, actorRole: viewer.role === "admin" ? "admin" : "customer", action: "account.sessions_revoked", targetType: "user", targetId: viewer.id });
    return { message: "sessionsRevoked" };
  });
}

/** Starts the Google OAuth flow (only when Google credentials are configured). */
export async function googleSignInAction(form: FormData) {
  const locale = await currentLocale(form);
  const nextRaw = form.get("next");
  const next = typeof nextRaw === "string" && /^\/(?!\/)[^\\\s]*$/.test(nextRaw) ? nextRaw : null;
  await enforceRateLimit("signInIp", await clientIp());
  const res = await callAuth(async () =>
    auth.api.signInSocial({
      body: {
        provider: "google",
        callbackURL: next ? localized(locale, next) : `/${locale}/account`,
        errorCallbackURL: `/${locale}/auth/sign-in?oauth=error`,
        newUserCallbackURL: `/${locale}/account?welcome=1`,
      },
      headers: await headers(),
    }),
  );
  if (res && "url" in res && res.url) redirect(res.url);
  redirect(`/${locale}/auth/sign-in?oauth=error`);
}
