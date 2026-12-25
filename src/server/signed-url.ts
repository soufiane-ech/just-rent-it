import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

/**
 * Short-lived HMAC-signed links for PRIVATE verification documents. The signature binds the
 * document id, the expiry AND the administrator, so a leaked link is useless to anyone else
 * (the download route also re-checks the admin session).
 */
const TTL_SECONDS = 5 * 60;

function sign(docId: string, adminId: string, exp: number) {
  return createHmac("sha256", env().FILE_SIGNING_SECRET).update(`${docId}.${adminId}.${exp}`).digest("base64url");
}

export function signedDocumentUrl(docId: string, adminId: string) {
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  return `/api/admin/documents/${docId}?exp=${exp}&sig=${sign(docId, adminId, exp)}`;
}

export function verifyDocumentSignature(docId: string, adminId: string, exp: string | null, sig: string | null) {
  const e = Number(exp);
  if (!exp || !sig || !Number.isInteger(e) || e < Math.floor(Date.now() / 1000)) return false;
  const expected = Buffer.from(sign(docId, adminId, e));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
