import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  // Images are pre-optimised to WebP variants at upload time (src/server/storage/images.ts).
  images: { unoptimized: true },
  experimental: {
    serverActions: {
      // Upload forms (up to 10 MB per file) go through Server Actions.
      bodySizeLimit: "12mb",
    },
  },
  serverExternalPackages: ["sharp", "postgres"],
  // Runtime data must never be copied into the standalone bundle: uploads, private verification
  // documents and dev-mail files (which contain sign-in tokens) live under STORAGE_LOCAL_DIR.
  outputFileTracingExcludes: {
    "*": ["storage/**", ".local/**", "historical/**", "docs/**", "tests/**", "scripts/**", ".env*"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
