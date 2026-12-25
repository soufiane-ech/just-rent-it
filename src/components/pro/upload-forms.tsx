"use client";

import { FileText, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { deleteDocumentAction, submitBusinessAction, uploadBusinessImageAction, uploadDocumentAction } from "@/app/[locale]/pro/actions";
import { useRouter } from "@/i18n/navigation";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { TextField } from "../ui/fields";

export function BusinessImageForm({ kind }: { kind: "logo" | "cover" }) {
  const t = useTranslations("pro.uploads");
  const router = useRouter();
  return (
    <ActionForm action={uploadBusinessImageAction} onSuccess={() => router.refresh()} resetOnSuccess className="grid gap-3" encType="multipart/form-data">
      <input type="hidden" name="kind" value={kind} />
      <TextField label={kind === "logo" ? t("logo") : t("cover")} name="file" type="file" accept="image/jpeg,image/png,image/webp" required hint={t("imageHint")} />
      <div>
        <SubmitButton variant="secondary" size="sm">{t("upload")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function DocumentUploadForm() {
  const t = useTranslations("pro.uploads");
  const router = useRouter();
  return (
    <ActionForm action={uploadDocumentAction} onSuccess={() => router.refresh()} resetOnSuccess className="grid gap-3" encType="multipart/form-data">
      <TextField label={t("document")} name="file" type="file" accept="application/pdf,image/jpeg,image/png" required hint={t("documentHint")} />
      <div>
        <SubmitButton variant="secondary" size="sm">{t("upload")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function DocumentList({ docs, canDelete }: { docs: { id: string; fileName: string; createdAt: string }[]; canDelete: boolean }) {
  const t = useTranslations("pro.uploads");
  const router = useRouter();
  if (!docs.length) return <p className="text-sm text-text-muted">{t("noDocuments")}</p>;
  return (
    <ul className="divide-y divide-sand-200 rounded-md border border-sand-300">
      {docs.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-text-muted" aria-hidden />
            <span className="truncate">{d.fileName}</span>
          </span>
          {canDelete ? (
            <ActionForm action={deleteDocumentAction} onSuccess={() => router.refresh()} showSuccess={false}>
              <input type="hidden" name="id" value={d.id} />
              <button type="submit" className="rounded p-1.5 text-danger-700 hover:bg-danger-50" aria-label={t("deleteDocument", { name: d.fileName })}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </ActionForm>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function SubmitForReviewButton() {
  const t = useTranslations("pro.onboarding");
  const router = useRouter();
  return (
    <ActionForm action={submitBusinessAction} onSuccess={() => router.refresh()}>
      <SubmitButton size="lg">{t("submit")}</SubmitButton>
    </ActionForm>
  );
}
