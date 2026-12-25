import { NextResponse } from "next/server";
import { audit } from "@/server/audit";
import { requireAdminForAction } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { safeFileName } from "@/server/storage/images";
import { storage } from "@/server/storage";
import { adminGetDocument } from "@/server/services/businesses";
import { verifyDocumentSignature } from "@/server/signed-url";

export const dynamic = "force-dynamic";

function contentDisposition(name: string) {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** Admin-only download of a private verification document (signed, short-lived, audited). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let admin;
  try {
    admin = await requireAdminForAction();
  } catch (err) {
    if (err instanceof AppError) return new NextResponse(null, { status: 404 });
    throw err;
  }
  const { id } = await params;
  const url = new URL(request.url);
  if (!/^[0-9a-f-]{36}$/.test(id) || !verifyDocumentSignature(id, admin.id, url.searchParams.get("exp"), url.searchParams.get("sig"))) {
    return new NextResponse(null, { status: 403 });
  }
  const doc = await adminGetDocument(admin.id, id);
  if (!doc) return new NextResponse(null, { status: 404 });
  const body = await storage().get("private", doc.storageKey);
  if (!body) return new NextResponse(null, { status: 404 });
  await audit({ actorId: admin.id, actorRole: "admin", action: "document.download", targetType: "verification_document", targetId: doc.id });
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": contentDisposition(safeFileName(doc.fileName)),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
