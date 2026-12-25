"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { productImageAction, uploadProductImageAction } from "@/app/[locale]/pro/actions";
import { useRouter } from "@/i18n/navigation";
import { mediaUrl } from "@/lib/media";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { TextField } from "../ui/fields";

export function ProductImages({ productId, images, canEdit, max }: { productId: string; images: { id: string; key: string; alt: string | null }[]; canEdit: boolean; max: number }) {
  const t = useTranslations("pro.images");
  const router = useRouter();
  return (
    <div className="grid gap-4">
      {images.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img, i) => (
            <li key={img.id} className="overflow-hidden rounded-md border border-sand-300 bg-white">
              { }
              <img src={mediaUrl(img.key, 480)} alt={img.alt ?? ""} className="aspect-[4/3] w-full object-cover" />
              <div className="flex items-center justify-between gap-1 p-1.5 text-xs">
                <span className="px-1 text-text-muted">{i === 0 ? t("cover") : `#${i + 1}`}</span>
                {canEdit ? (
                  <span className="flex">
                    {(["up", "down", "delete"] as const).map((op) =>
                      (op === "up" && i === 0) || (op === "down" && i === images.length - 1) ? null : (
                        <ActionForm key={op} action={productImageAction} onSuccess={() => router.refresh()} showSuccess={false}>
                          <input type="hidden" name="id" value={img.id} />
                          <input type="hidden" name="op" value={op} />
                          <button
                            type="submit"
                            className={op === "delete" ? "rounded p-1.5 text-danger-700 hover:bg-danger-50" : "rounded p-1.5 hover:bg-sand-200"}
                            aria-label={t(op, { n: i + 1 })}
                          >
                            {op === "up" ? <ArrowUp className="h-4 w-4" aria-hidden /> : op === "down" ? <ArrowDown className="h-4 w-4" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
                          </button>
                        </ActionForm>
                      ),
                    )}
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-text-muted">{t("none")}</p>
      )}
      {canEdit && images.length < max ? (
        <ActionForm action={uploadProductImageAction} onSuccess={() => router.refresh()} resetOnSuccess className="grid gap-3 sm:max-w-md" encType="multipart/form-data">
          <input type="hidden" name="productId" value={productId} />
          <TextField label={t("add")} name="files" type="file" accept="image/jpeg,image/png,image/webp" multiple required hint={t("hint", { max })} />
          <TextField label={t("alt")} name="altText" maxLength={200} optionalLabel={t("optional")} hint={t("altHint")} />
          <div>
            <SubmitButton variant="secondary" size="sm" pendingLabel={t("uploading")}>{t("upload")}</SubmitButton>
          </div>
        </ActionForm>
      ) : null}
    </div>
  );
}
