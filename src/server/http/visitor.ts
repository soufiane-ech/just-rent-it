import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { clientIp } from "./client-ip";

const BOT_RE = /bot|crawl|spider|slurp|facebookexternalhit|preview|monitor|headless|lighthouse/i;

/**
 * Cookie-less visitor key for view de-duplication: a hash of IP + user agent, computed in memory
 * and then re-hashed with a DAILY salt by the analytics service. The raw IP is never stored.
 * Returns null for obvious bots so they do not inflate business statistics.
 */
export async function visitorKey(): Promise<string | null> {
  const ua = (await headers()).get("user-agent") ?? "";
  if (!ua || BOT_RE.test(ua)) return null;
  return createHash("sha256").update(`${await clientIp()}|${ua}`).digest("hex");
}
