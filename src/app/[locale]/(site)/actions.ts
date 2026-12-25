"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import type { ActionState } from "@/lib/action-state";
import { parseForm, runAction } from "@/server/actions/run";
import { requireViewerForAction } from "@/server/auth/session";
import { startConversation } from "@/server/services/messaging";
import { toggleFavorite } from "@/server/services/favorites";
import { createReport } from "@/server/services/reports";
import { createRentalRequest } from "@/server/services/requests";
import { track } from "@/server/services/analytics";
import { rentalRequestSchema, reportSchema, startConversationSchema, uuidSchema } from "@/server/validation";

/** Public-page Server Actions (signed-in customers). Identity always comes from the session. */

export async function toggleFavoriteAction(productId: string): Promise<NonNullable<ActionState>> {
  const res = await runAction(async () => {
    const viewer = await requireViewerForAction();
    const id = uuidSchema.parse(productId);
    const favorite = await toggleFavorite(viewer, id);
    if (favorite) await track({ type: "favorite_add", productId: id, userId: viewer.id });
    return { data: { favorite } };
  });
  return res ?? { ok: false, error: "unexpected" };
}

export async function createRequestAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await getLocale();
  let id: string | null = null;
  const result = await runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(rentalRequestSchema, form);
    id = await createRentalRequest(viewer, input);
  });
  if (result?.ok && id) redirect(`/${locale}/account/requests/${id}?created=1`);
  return result;
}

export async function contactBusinessAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await getLocale();
  let id: string | null = null;
  const result = await runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(startConversationSchema, form);
    id = await startConversation(viewer, input.businessId, input.productId, input.body);
  });
  if (result?.ok && id) redirect(`/${locale}/account/messages/${id}`);
  return result;
}

export async function reportAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    const input = parseForm(reportSchema, form);
    await createReport(viewer, input);
    return { message: "reportSent" };
  });
}

