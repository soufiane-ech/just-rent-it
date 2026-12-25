/**
 * Multilingual text normalisation used BOTH when indexing products (`products.search_text`)
 * and when parsing search queries, so that matching is accent-, case- and diacritic-insensitive
 * in French, English and Arabic.
 *
 * Arabic rules (practical search behaviour):
 *  - remove tashkeel (harakat), superscript alef and tatweel
 *  - unify alef forms (أ إ آ ٱ → ا), alef maqsura (ى → ي), taa marbuta (ة → ه)
 *  - unify hamza carriers (ؤ → و, ئ → ي)
 *  - convert Arabic-Indic and Persian digits to ASCII digits
 */
const ARABIC_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const LATIN_COMBINING = /[\u0300-\u036f]/g;

export function normalizeText(input: string): string {
  return input
    .normalize("NFKD")
    .replace(LATIN_COMBINING, "")
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
    .replace(/\u0649/g, "\u064A")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u0624/g, "\u0648")
    .replace(/\u0626/g, "\u064A")
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[œ]/g, "oe")
    .replace(/[æ]/g, "ae")
    .replace(/ß/g, "ss")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Splits a query into at most `max` normalised tokens of at least 2 characters. */
export function tokenizeQuery(query: string, max = 8): string[] {
  const tokens = normalizeText(query)
    .split(" ")
    .filter((t) => t.length >= 2);
  return Array.from(new Set(tokens)).slice(0, max);
}

/** Escapes LIKE wildcards so user input is matched literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** URL slug (ASCII). Non-Latin titles fall back to `fallback`. */
export function slugify(input: string, fallback = "item"): string {
  const base = input
    .normalize("NFKD")
    .replace(LATIN_COMBINING, "")
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return base.length >= 2 ? base : fallback;
}
