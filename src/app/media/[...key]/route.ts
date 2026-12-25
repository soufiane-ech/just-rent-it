import { NextResponse } from "next/server";
import { KEY_RE, storage } from "@/server/storage";

/**
 * Serves PUBLIC images (WebP variants only) from the storage driver. Private documents are never
 * served here: they go through the admin-only signed route. In production with R2, set
 * NEXT_PUBLIC_MEDIA_BASE_URL to the public bucket domain so images bypass the app entirely.
 */
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  if (!key.endsWith(".webp") || !KEY_RE.test(key) || key.includes("..") || key.length > 200) {
    return new NextResponse(null, { status: 404 });
  }
  const body = await storage().get("public", key);
  if (!body) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
    },
  });
}
