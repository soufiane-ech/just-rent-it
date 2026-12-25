"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { formToObject, parseForm, runAction } from "@/server/actions/run";
import { requireBusinessForAction, requireViewerForAction } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { enforceRateLimit } from "@/server/rate-limit";
import { cancelBlock, createBlock } from "@/server/services/availability";
import {
  addVerificationDocument,
  deleteOwnDocument,
  saveBusinessProfile,
  submitBusinessForReview,
  uploadBusinessImage,
} from "@/server/services/businesses";
import {
  addProductImage,
  createProduct,
  deleteProductImage,
  moveProductImage,
  transitionProduct,
  updateProduct,
} from "@/server/services/products";
import { sendQuote, withdrawQuote } from "@/server/services/quotes";
import { respondToRequest } from "@/server/services/requests";
import { businessReservationAction } from "@/server/services/reservations";
import { respondToReview } from "@/server/services/reviews";
import { becomeProfessional } from "@/server/services/account";
import {
  blockSchema,
  businessProfileSchema,
  DAYS,
  productSchema,
  quoteSchema,
  requestResponseSchema,
  reservationActionSchema,
  reviewResponseSchema,
  uuidSchema,
} from "@/server/validation";

/**
 * Professional Server Actions. The business is ALWAYS resolved from the caller's server-side
 * membership (requireBusinessForAction); ids in forms are only used as lookups that the services
 * scope to that business.
 */

const asArray = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

function profileInput(form: FormData) {
  const raw = formToObject(form);
  const hours: Record<string, { open: string; close: string } | null> = {};
  let anyHours = false;
  for (const d of DAYS) {
    const open = String(raw[`hours_${d}_open`] ?? "");
    const close = String(raw[`hours_${d}_close`] ?? "");
    if (open && close) {
      hours[d] = { open, close };
      anyHours = true;
    } else hours[d] = null;
  }
  return { ...raw, categoryIds: asArray(raw.categoryIds), hours: anyHours ? hours : undefined };
}

export async function saveBusinessProfileAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const viewer = await requireViewerForAction();
    await enforceRateLimit("mutation", viewer.id);
    const input = parseForm(businessProfileSchema, profileInput(form));
    await saveBusinessProfile(viewer, input);
    return { message: "businessSaved" };
  });
}

export async function submitBusinessAction(_: ActionState): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    await submitBusinessForReview(ctx);
    return { message: "businessSubmitted" };
  });
}

const fileOf = (form: FormData, name: string) => {
  const f = form.get(name);
  if (!(f instanceof File) || f.size === 0) throw new AppError("validation", { [name]: "required" });
  return f;
};

export async function uploadBusinessImageAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    const kind = z.enum(["logo", "cover"]).parse(form.get("kind"));
    await uploadBusinessImage(ctx, kind, fileOf(form, "file"));
    return { message: "imageUploaded" };
  });
}

export async function uploadDocumentAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    await addVerificationDocument(ctx, fileOf(form, "file"));
    return { message: "documentUploaded" };
  });
}

export async function deleteDocumentAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    await deleteOwnDocument(ctx, uuidSchema.parse(form.get("id")));
    return { message: "documentDeleted" };
  });
}

// --- Products ----------------------------------------------------------------------------

function attributesOf(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form.entries()) {
    if (typeof v === "string" && k.startsWith("attr_") && /^attr_[a-z][a-z0-9_]{0,39}$/.test(k)) out[k.slice(5)] = v;
  }
  return out;
}

export async function saveProductAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await getLocale();
  let createdId: string | null = null;
  const result = await runAction(async () => {
    const ctx = await requireBusinessForAction();
    await enforceRateLimit("mutation", ctx.viewer.id);
    const input = parseForm(productSchema, form);
    const id = form.get("productId");
    if (typeof id === "string" && id) {
      await updateProduct(ctx, uuidSchema.parse(id), input, attributesOf(form));
      return { message: "productSaved" };
    }
    createdId = await createProduct(ctx, input, attributesOf(form));
  });
  if (result?.ok && createdId) redirect(`/${locale}/pro/products/${createdId}?created=1`);
  return result;
}

export async function transitionProductAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    const { id, to } = z
      .object({ id: uuidSchema, to: z.enum(["draft", "pending_review", "published", "unpublished", "archived"]) })
      .parse(formToObject(form));
    await transitionProduct(ctx, id, to);
    return { message: `product_${to}` };
  });
}

export async function uploadProductImageAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    const productId = uuidSchema.parse(form.get("productId"));
    const alt = String(form.get("altText") ?? "").trim().slice(0, 200) || null;
    const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) throw new AppError("validation", { files: "required" });
    if (files.length > 10) throw new AppError("too_many_files");
    for (const f of files) await addProductImage(ctx, productId, f, alt);
    return { message: "imageUploaded" };
  });
}

export async function productImageAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    const { id, op } = z.object({ id: uuidSchema, op: z.enum(["delete", "up", "down"]) }).parse(formToObject(form));
    if (op === "delete") await deleteProductImage(ctx, id);
    else await moveProductImage(ctx, id, op);
  });
}

// --- Requests, quotes, reservations ------------------------------------------------------

export async function respondToRequestAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    const input = parseForm(requestResponseSchema, form);
    await respondToRequest(ctx, input.requestId, input.action, input.note);
    return { message: `request_${input.action}` };
  });
}

export async function sendQuoteAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    const raw = formToObject(form);
    const productIds = asArray(raw.item_productId);
    const quantities = asArray(raw.item_quantity);
    const amounts = asArray(raw.item_amount);
    const feeLabels = asArray(raw.fee_label);
    const feeAmounts = asArray(raw.fee_amount);
    const input = parseForm(quoteSchema, {
      requestId: raw.requestId,
      startsAt: raw.startsAt,
      endsAt: raw.endsAt,
      conditions: raw.conditions,
      validDays: raw.validDays,
      items: productIds
        .map((productId, i) => ({ productId, quantity: quantities[i] ?? "", amount: amounts[i] ?? "" }))
        .filter((i) => i.productId),
      fees: feeLabels
        .map((label, i) => ({ label, amount: feeAmounts[i] ?? "" }))
        .filter((f) => f.label.trim() || f.amount.trim()),
    });
    await sendQuote(ctx, input);
    return { message: "quoteSent" };
  });
}

export async function withdrawQuoteAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    await withdrawQuote(ctx, uuidSchema.parse(form.get("id")));
    return { message: "quoteWithdrawn" };
  });
}

export async function reservationAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    const input = parseForm(reservationActionSchema, form);
    await businessReservationAction(ctx, input.reservationId, input.action, input.reason);
    return { message: `reservation_${input.action}` };
  });
}

// --- Availability ----------------------------------------------------------------------

export async function createBlockAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    const input = parseForm(blockSchema, form);
    await createBlock(ctx, input);
    return { message: "blockCreated" };
  });
}

export async function cancelBlockAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    await cancelBlock(ctx, uuidSchema.parse(form.get("id")));
    return { message: "blockCancelled" };
  });
}

// --- Reviews --------------------------------------------------------------------------

export async function respondToReviewAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireBusinessForAction();
    const input = parseForm(reviewResponseSchema, form);
    await respondToReview(ctx, input.reviewId, input.response);
    return { message: "reviewResponded" };
  });
}

export async function becomeProfessionalAction(): Promise<void> {
  const viewer = await requireViewerForAction();
  await becomeProfessional(viewer);
  redirect(`/${await getLocale()}/pro/onboarding`);
}
