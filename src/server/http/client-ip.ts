import "server-only";
import { headers } from "next/headers";

/**
 * Client IP for rate limiting. In production the reverse proxy (Caddy) MUST overwrite
 * `X-Real-IP` with the TCP peer address (see docs/DEPLOYMENT.md), so it cannot be spoofed.
 * The right-most `X-Forwarded-For` entry (added by our own proxy) is the fallback.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const real = h.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const fwd = h.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last.slice(0, 64);
  }
  return "unknown";
}
