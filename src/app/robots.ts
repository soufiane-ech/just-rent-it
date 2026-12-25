import type { MetadataRoute } from "next";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

/**
 * Private areas are disallowed (they are also `noindex` and require authentication). Non-production
 * deployments (staging, previews) are fully disallowed so they never compete with production.
 */
export default function robots(): MetadataRoute.Robots {
  const base = env().APP_URL;
  const isProductionSite = process.env.NODE_ENV === "production" && process.env.JRI_ALLOW_INDEXING === "true";
  if (!isProductionSite) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  const privatePaths = ["account", "pro", "admin", "auth"].flatMap((p) => ["fr", "ar", "en"].map((l) => `/${l}/${p}`));
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", ...privatePaths] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
