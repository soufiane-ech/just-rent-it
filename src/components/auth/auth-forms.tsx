"use client";

import { Copy, MailCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  changePasswordAction,
  confirmTwoFactorAction,
  disableTwoFactorAction,
  requestPasswordResetAction,
  resendVerificationAction,
  resetPasswordAction,
  signInAction,
  signUpAction,
  startTwoFactorAction,
  verifyTwoFactorAction,
} from "@/app/[locale]/auth/actions";
import { Link } from "@/i18n/navigation";
import type { ActionState } from "@/lib/action-state";
import { ActionForm, SubmitButton, useFieldError } from "../ui/action-form";
import { Button } from "../ui/button";
import { CheckboxField, TextField } from "../ui/fields";
import { Notice } from "../ui/notice";

function LocaleInput() {
  return <input type="hidden" name="locale" value={useLocale()} />;
}

export function SignInForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  return (
    <ActionForm action={signInAction} className="grid gap-4">
      <LocaleInput />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <TextField label={t("email")} name="email" type="email" autoComplete="email" required inputMode="email" />
      <div>
        <TextField label={t("password")} name="password" type="password" autoComplete="current-password" required />
        <div className="mt-2 text-end">
          <Link href="/auth/forgot-password" className="text-sm font-semibold text-ink-700 underline underline-offset-4">
            {t("forgotPassword")}
          </Link>
        </div>
      </div>
      <SubmitButton className="w-full" pendingLabel={t("signingIn")}>{t("signIn")}</SubmitButton>
    </ActionForm>
  );
}

export function TwoFactorChallengeForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const [method, setMethod] = useState<"totp" | "backup">("totp");
  return (
    <ActionForm action={verifyTwoFactorAction} className="grid gap-4">
      <LocaleInput />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <input type="hidden" name="method" value={method} />
      <TextField
        key={method}
        label={method === "totp" ? t("totpCode") : t("backupCode")}
        hint={method === "totp" ? t("totpHint") : t("backupHint")}
        name="code"
        autoComplete="one-time-code"
        inputMode={method === "totp" ? "numeric" : "text"}
        required
        autoFocus
        dir="ltr"
      />
      <CheckboxField label={t("trustDevice")} hint={t("trustDeviceHint")} name="trustDevice" />
      <SubmitButton className="w-full">{t("verify")}</SubmitButton>
      <Button variant="link" onClick={() => setMethod(method === "totp" ? "backup" : "totp")} className="justify-self-center text-sm">
        {method === "totp" ? t("useBackupCode") : t("useAuthenticator")}
      </Button>
    </ActionForm>
  );
}

export function SignUpForm({ defaultType }: { defaultType: "customer" | "professional" }) {
  const t = useTranslations("auth");
  const [done, setDone] = useState(false);
  const [type, setType] = useState(defaultType);
  const typeError = useFieldError("accountType");
  if (done) {
    return (
      <div className="text-center" role="status">
        <MailCheck className="mx-auto h-12 w-12 text-leaf-700" aria-hidden />
        <h2 className="mt-4 text-xl font-bold">{t("checkEmailTitle")}</h2>
        <p className="mt-2 text-text-muted">{t("checkEmailBody")}</p>
        <div className="mt-6">
          <ResendVerificationForm />
        </div>
      </div>
    );
  }
  return (
    <ActionForm action={signUpAction} className="grid gap-4" onSuccess={() => setDone(true)} showSuccess={false}>
      <LocaleInput />
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t("accountTypeLabel")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["customer", "professional"] as const).map((v) => (
            <label
              key={v}
              className="flex cursor-pointer gap-3 rounded-md border border-sand-300 p-3 has-[:checked]:border-ink-700 has-[:checked]:bg-ink-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink-700"
            >
              <input type="radio" name="accountType" value={v} checked={type === v} onChange={() => setType(v)} className="mt-1 accent-ink-800" />
              <span>
                <span className="block text-sm font-semibold">{t(`accountType.${v}`)}</span>
                <span className="block text-xs text-text-muted">{t(`accountType.${v}Hint`)}</span>
              </span>
            </label>
          ))}
        </div>
        {typeError ? <p className="mt-1.5 text-sm font-medium text-danger-700">{t("accountTypeRequired")}</p> : null}
      </fieldset>
      <TextField label={type === "professional" ? t("contactName") : t("fullName")} name="name" autoComplete="name" required maxLength={80} />
      <TextField label={t("email")} name="email" type="email" autoComplete="email" required inputMode="email" />
      <TextField label={t("password")} hint={t("passwordHint")} name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} />
      <CheckboxField
        name="acceptTerms"
        required
        label={t.rich("acceptTerms", {
          terms: (c) => <Link href="/legal/terms" className="font-semibold underline" target="_blank">{c}</Link>,
          privacy: (c) => <Link href="/legal/privacy" className="font-semibold underline" target="_blank">{c}</Link>,
        })}
      />
      <SubmitButton className="w-full">{t("createAccount")}</SubmitButton>
    </ActionForm>
  );
}

export function ResendVerificationForm() {
  const t = useTranslations("auth");
  return (
    <ActionForm action={resendVerificationAction} className="grid gap-3 text-start">
      <LocaleInput />
      <TextField label={t("resendLabel")} name="email" type="email" autoComplete="email" required />
      <SubmitButton variant="secondary">{t("resendVerification")}</SubmitButton>
    </ActionForm>
  );
}

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  return (
    <ActionForm action={requestPasswordResetAction} className="grid gap-4" resetOnSuccess>
      <LocaleInput />
      <TextField label={t("email")} name="email" type="email" autoComplete="email" required />
      <SubmitButton className="w-full">{t("sendResetLink")}</SubmitButton>
    </ActionForm>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations("auth");
  return (
    <ActionForm action={resetPasswordAction} className="grid gap-4">
      <LocaleInput />
      <input type="hidden" name="token" value={token} />
      <TextField label={t("newPassword")} hint={t("passwordHint")} name="password" type="password" autoComplete="new-password" required minLength={10} />
      <TextField label={t("confirmPassword")} name="confirm" type="password" autoComplete="new-password" required />
      <SubmitButton className="w-full">{t("resetPassword")}</SubmitButton>
    </ActionForm>
  );
}

export function ChangePasswordForm() {
  const t = useTranslations("auth");
  return (
    <ActionForm action={changePasswordAction} className="grid max-w-md gap-4" resetOnSuccess>
      <TextField label={t("currentPassword")} name="currentPassword" type="password" autoComplete="current-password" required />
      <TextField label={t("newPassword")} hint={t("passwordHint")} name="password" type="password" autoComplete="new-password" required minLength={10} />
      <TextField label={t("confirmPassword")} name="confirm" type="password" autoComplete="new-password" required />
      <div>
        <SubmitButton>{t("changePassword")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Two-step TOTP enrolment: password → QR code + backup codes → confirmation code. */
export function TwoFactorSetup() {
  const t = useTranslations("auth");
  const [setup, setSetup] = useState<{ qr: string; secret: string; backupCodes: string[] } | null>(null);
  const [copied, setCopied] = useState(false);
  const onStarted = (s: ActionState) => {
    const d = s?.data;
    if (d && typeof d.qr === "string") {
      setSetup({ qr: d.qr, secret: String(d.secret ?? ""), backupCodes: String(d.backupCodes ?? "").split(" ").filter(Boolean) });
    }
  };
  if (!setup) {
    return (
      <ActionForm action={startTwoFactorAction} onSuccess={onStarted} className="grid max-w-md gap-4">
        <TextField label={t("confirmWithPassword")} name="password" type="password" autoComplete="current-password" required />
        <div>
          <SubmitButton>{t("startTwoFactor")}</SubmitButton>
        </div>
      </ActionForm>
    );
  }
  return (
    <div className="grid gap-6 md:grid-cols-[auto_1fr]">
      <div>
        { }
        <img src={setup.qr} alt={t("qrAlt")} width={220} height={220} className="rounded-md border border-sand-300 bg-white" />
        <p className="mt-2 max-w-[220px] break-all text-xs text-text-muted" dir="ltr">
          {t("manualKey")}: <code className="font-mono">{setup.secret}</code>
        </p>
      </div>
      <div className="grid content-start gap-4">
        <ol className="list-decimal space-y-1 ps-5 text-sm text-text-muted">
          <li>{t("setupStep1")}</li>
          <li>{t("setupStep2")}</li>
          <li>{t("setupStep3")}</li>
        </ol>
        <Notice tone="warning" title={t("backupCodesTitle")}>
          <p>{t("backupCodesBody")}</p>
          <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm text-text" dir="ltr">
            {setup.backupCodes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <Button
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={() => {
              void navigator.clipboard?.writeText(setup.backupCodes.join("\n")).then(() => setCopied(true));
            }}
          >
            <Copy className="h-4 w-4" aria-hidden />
            {copied ? t("copied") : t("copyCodes")}
          </Button>
        </Notice>
        <ActionForm action={confirmTwoFactorAction} className="grid max-w-xs gap-3">
          <input type="hidden" name="method" value="totp" />
          <TextField label={t("totpCode")} name="code" inputMode="numeric" autoComplete="one-time-code" required dir="ltr" />
          <div>
            <SubmitButton>{t("activateTwoFactor")}</SubmitButton>
          </div>
        </ActionForm>
      </div>
    </div>
  );
}

export function DisableTwoFactorForm() {
  const t = useTranslations("auth");
  return (
    <ActionForm action={disableTwoFactorAction} className="grid max-w-md gap-4">
      <TextField label={t("confirmWithPassword")} name="password" type="password" autoComplete="current-password" required />
      <div>
        <SubmitButton variant="danger">{t("disableTwoFactor")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
