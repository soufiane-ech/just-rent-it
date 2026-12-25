"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { parseForm, runAction } from "@/server/actions/run";
import { auth } from "@/server/auth/auth";
import { requireViewerForAction } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { enforceRateLimit } from "@/server/rate-limit";
import { deleteAccount, hasPasswordCredential, updateProfile } from "@/server/services/account";
import { sendMessage } from "@/server/services/messaging";
import { markNotificationsRead, updatePreferences } from "@/server/services/notifications";
import { acceptQuote, declineQuote } from "@/server/services/quotes";
import { customerCancelRequest } from "@/server/services/requests";
import { customerCancelReservation } from "@/server/services/reservations";
import { createReview } from "@/server/services/reviews";
import { messageSchema, preferencesSchema, profileSchema, reviewSchema, uuidSchema } from "@/server/validation";

/** Customer-account Server Actions. Every action re-resolves the viewer from the session. */

export async function updateProfileAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(profileSchema, form);
    await updateProfile(viewer, input);
    return { message: "profileSaved" };
  });
}

export async function updatePreferencesAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    await updatePreferences(viewer.id, parseForm(preferencesSchema, form));
    return { message: "preferencesSaved" };
  });
}

/** Shared by customers and business members: access is decided by RLS + participant checks. */
export async function sendMessageAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(messageSchema, form);
    await sendMessage(viewer, input.conversationId, input.body);
  });
}

export async function markAllNotificationsReadAction(): Promise<void> {
  const viewer = await requireViewerForAction();
  await markNotificationsRead(viewer.id);
}

const idForm = z.object({ id: uuidSchema, reason: z.string().trim().max(500).optional() });

export async function cancelRequestAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    const { id } = parseForm(idForm, form);
    await customerCancelRequest(viewer, id);
    return { message: "requestCancelled" };
  });
}

export async function acceptQuoteAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await getLocale();
  let reservationId: string | null = null;
  const result = await runAction(async () => {
    const viewer = await requireViewerForAction();
    const { id } = parseForm(idForm, form);
    reservationId = await acceptQuote(viewer, id);
  });
  if (result?.ok && reservationId) redirect(`/${locale}/account/reservations/${reservationId}?confirmed=1`);
  return result;
}

export async function declineQuoteAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    const { id } = parseForm(idForm, form);
    await declineQuote(viewer, id);
    return { message: "quoteDeclined" };
  });
}

export async function cancelReservationAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    const { id, reason } = parseForm(idForm, form);
    await customerCancelReservation(viewer, id, reason || null);
    return { message: "reservationCancelled" };
  });
}

export async function createReviewAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(reviewSchema, form);
    await createReview(viewer, input.reservationId, input.rating, input.body);
    return { message: "reviewPublished" };
  });
}

const deleteSchema = z.object({
  password: z.string().max(128).optional(),
  confirm: z.string().trim().refine((v) => v.toUpperCase() === "DELETE" || v === "SUPPRIMER" || v === "حذف", { message: "confirm_delete" }),
});

/**
 * Account deletion requires re-authentication: the password, or for Google-only accounts a session
 * created less than 10 minutes ago.
 */
export async function deleteAccountAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await getLocale();
  const result = await runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(deleteSchema, form);
    await enforceRateLimit("passwordChange", viewer.id);
    const h = await headers();
    if (await hasPasswordCredential(viewer.id)) {
      if (!input.password) throw new AppError("reauth_failed", { password: "required" });
      const ok = await auth.api.verifyPassword({ body: { password: input.password }, headers: h }).then(
        () => true,
        () => false,
      );
      if (!ok) throw new AppError("reauth_failed");
    } else {
      const session = await auth.api.getSession({ headers: h });
      const created = session?.session.createdAt ? new Date(session.session.createdAt).getTime() : 0;
      if (Date.now() - created > 10 * 60_000) throw new AppError("reauth_failed");
    }
    await deleteAccount(viewer);
    await auth.api.signOut({ headers: h }).catch(() => undefined);
  });
  if (result?.ok) redirect(`/${locale}?deleted=1`);
  return result;
}
