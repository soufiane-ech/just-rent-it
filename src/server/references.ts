import "server-only";
import { randomInt } from "node:crypto";

// Unambiguous alphabet (no 0/O, 1/I/L).
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Human-friendly unique reference, e.g. "R-7KQ4M2XP". Uniqueness is enforced by the database. */
export function newReference(prefix: "R" | "Q" | "B"): string {
  let out = "";
  for (let i = 0; i < 8; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return `${prefix}-${out}`;
}

/** Random suffix for slugs. */
export function slugSuffix(): string {
  let out = "";
  for (let i = 0; i < 5; i++) out += ALPHABET[randomInt(ALPHABET.length)]!.toLowerCase();
  return out;
}
