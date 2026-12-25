import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";
import { describe, expect, it } from "vitest";
import { NOTIFICATION_PARAM_DEFAULTS } from "@/lib/notification-params";
import { extractKeys, flattenMessages, patternRegExp } from "../../scripts/i18n-keys";

const ROOT = path.resolve(import.meta.dirname, "../..");
const LOCALES = ["fr", "ar", "en"] as const;
const dicts = Object.fromEntries(
  LOCALES.map((l) => [l, flattenMessages(JSON.parse(readFileSync(path.join(ROOT, `messages/${l}.json`), "utf8")))]),
) as Record<(typeof LOCALES)[number], Map<string, unknown>>;
const fr = dicts.fr;
const leaves = (d: Map<string, unknown>) => [...d].filter(([, v]) => typeof v === "string" || Array.isArray(v));
const stringLeaves = (d: Map<string, unknown>) => [...d].filter((e): e is [string, string] => typeof e[1] === "string");
const uses = extractKeys(ROOT);

/** Argument and tag names used by an ICU message (pound signs excluded). */
function argsOf(message: string): { args: Set<string>; tags: Set<string> } {
  const args = new Set<string>();
  const tags = new Set<string>();
  const walk = (els: MessageFormatElement[]) => {
    for (const el of els) {
      if (el.type === TYPE.argument || el.type === TYPE.number || el.type === TYPE.date || el.type === TYPE.time) args.add(el.value);
      if (el.type === TYPE.select || el.type === TYPE.plural) {
        args.add(el.value);
        for (const opt of Object.values(el.options)) walk(opt.value);
      }
      if (el.type === TYPE.tag) {
        tags.add(el.value);
        walk(el.children);
      }
    }
  };
  walk(parse(message));
  return { args, tags };
}

const EMAIL_TEMPLATES = [
  "verifyEmail", "resetPassword", "existingAccountSignUp", "businessApproved", "businessRejected", "businessSuspended",
  "productRejected", "newRequest", "requestUpdate", "newQuote", "quoteAccepted", "quoteDeclined", "reservationConfirmed",
  "reservationCancelled", "reservationReminder", "newMessage", "reviewInvitation",
];
const AUTH_EMAILS = new Set(["verifyEmail", "resetPassword", "existingAccountSignUp"]);

describe("translation dictionaries", () => {
  it("have identical keys in every locale", () => {
    const keys = (l: (typeof LOCALES)[number]) => leaves(dicts[l]).map(([k]) => k).sort();
    expect(keys("ar")).toEqual(keys("fr"));
    expect(keys("en")).toEqual(keys("fr"));
  });

  it("have no empty strings", () => {
    for (const l of LOCALES) {
      const empty = stringLeaves(dicts[l]).filter(([, v]) => !v.trim()).map(([k]) => k);
      expect(empty, l).toEqual([]);
    }
  });

  it("contain valid ICU messages whose placeholders match across locales", () => {
    for (const [key, value] of stringLeaves(fr)) {
      const ref = argsOf(value);
      for (const l of ["ar", "en"] as const) {
        const other = dicts[l].get(key) as string;
        const o = argsOf(other);
        expect([...o.args].sort(), `${l}:${key}`).toEqual([...ref.args].sort());
        expect([...o.tags].sort(), `${l}:${key}`).toEqual([...ref.tags].sort());
      }
    }
  });

  it("keep legal documents structurally aligned", () => {
    for (const [key, value] of leaves(fr)) {
      if (!Array.isArray(value)) continue;
      for (const l of ["ar", "en"] as const) {
        const other = dicts[l].get(key) as { h: string; p: string[] }[];
        expect(other.length, `${l}:${key}`).toBe(value.length);
        other.forEach((s, i) => {
          expect(typeof s.h).toBe("string");
          expect(s.p.length, `${l}:${key}[${i}]`).toBeGreaterThan(0);
        });
      }
    }
  });
});

describe("translation keys used in code", () => {
  it("all exist in the dictionaries", () => {
    const keys = [...fr.keys()];
    const missing = new Set<string>();
    for (const u of uses) {
      if (u.kind === "exact" && !fr.has(u.key)) missing.add(`${u.key} (${u.file}:${u.line})`);
      if (u.kind === "pattern" && !keys.some((k) => patternRegExp(u.key).test(k))) missing.add(`${u.key} (${u.file}:${u.line})`);
    }
    expect([...missing]).toEqual([]);
  });

  it("receive every placeholder their message needs", () => {
    const problems: string[] = [];
    const check = (key: string, values: string[], where: string) => {
      const msg = fr.get(key);
      if (typeof msg !== "string") return;
      const { args, tags } = argsOf(msg);
      for (const a of [...args, ...tags]) if (!values.includes(a)) problems.push(`${key} needs {${a}} at ${where}`);
    };
    for (const u of uses) {
      if (u.values === null || u.method === "raw" || u.method === "has") continue;
      const where = `${u.file}:${u.line}`;
      if (u.kind === "exact") check(u.key, u.values, where);
      if (u.kind === "pattern") for (const k of fr.keys()) if (patternRegExp(u.key).test(k)) check(k, u.values, where);
    }
    expect(problems).toEqual([]);
  });

  it("use tags only in rich-text messages", () => {
    const rich = new Set(uses.filter((u) => u.method === "rich" || u.method === "markup").map((u) => u.key));
    for (const [key, value] of stringLeaves(fr)) {
      if (argsOf(value).tags.size) expect(rich.has(key), key).toBe(true);
    }
  });

  it("notification and email messages only use known payload fields", () => {
    const allowed = new Set(Object.keys(NOTIFICATION_PARAM_DEFAULTS));
    for (const [key, value] of stringLeaves(fr)) {
      if (!key.startsWith("notifications.types.") && !key.startsWith("email.")) continue;
      const template = key.split(".")[1]!;
      for (const a of argsOf(value).args) {
        expect(AUTH_EMAILS.has(template) || key.endsWith(".cta") || key === "email.footer" ? false : allowed.has(a), `${key} uses {${a}}`).toBe(true);
      }
    }
    for (const t of EMAIL_TEMPLATES) for (const part of ["subject", "body", "cta"]) expect(fr.has(`email.${t}.${part}`), `email.${t}.${part}`).toBe(true);
    expect(fr.has("email.footer")).toBe(true);
  });

  it("has no unresolvable dynamic keys outside the reviewed list", () => {
    // Dynamic keys are validated by hand: they come from closed enums (status values, image
    // operations, validation codes) whose keys are covered by the dictionary tests above.
    const reviewed = new Set([
      "status.business.s",
      "status.business.e.fromStatus",
      "status.business.e.toStatus",
      "status.product.s",
      "status.product.f",
      "validation.e",
      "validation.code",
      "pro.images.op",
      "pro.productActions.to",
    ]);
    const unknown = uses.filter((u) => u.kind === "dynamic" && !reviewed.has(u.key)).map((u) => `${u.key} (${u.file}:${u.line})`);
    expect(unknown).toEqual([]);
  });
});

describe("server-produced message codes", () => {
  const read = (p: string) => readFileSync(path.join(ROOT, p), "utf8");
  const walk = (dir: string): string[] =>
    readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : [],
    );
  const sources = walk("src").map((f) => [f, read(f)] as const);
  const all = (re: RegExp, text: string) => [...text.matchAll(re)].map((m) => m[1]!);

  it("every ErrorCode has an errors.* message", () => {
    const union = read("src/server/errors.ts").match(/export type ErrorCode =([^;]+);/)![1]!;
    const codes = all(/"([a-z_]+)"/g, union);
    expect(codes.length).toBeGreaterThan(20);
    expect(codes.filter((c) => !fr.has(`errors.${c}`))).toEqual([]);
  });

  it("every validation code used by the server has a validation.* message", () => {
    const codes = new Set<string>();
    const validation = read("src/server/validation.ts");
    for (const c of all(/"([a-z_]+)"\)/g, validation)) codes.add(c);
    for (const c of all(/message: "([a-z_]+)"/g, validation)) codes.add(c);
    for (const c of all(/return "([a-z_]+)"/g, read("src/domain/time.ts"))) codes.add(c);
    for (const [, text] of sources) {
      for (const obj of all(/AppError\("validation", \{([^}]*)\}/g, text)) for (const c of all(/"([a-z_]+)"/g, obj)) codes.add(c);
      for (const c of all(/missing\.\w+ = "([a-z_]+)"/g, text)) codes.add(c);
      for (const c of all(/message: "([a-z_]+)"/g, text.includes("z.") ? text.replace(/return \{[^}]*\}/g, "") : "")) codes.add(c);
    }
    // zod literal/enum helpers that are not message codes
    for (const ignore of ["true", "on", "local", "s3"]) codes.delete(ignore);
    expect([...codes].filter((c) => !fr.has(`validation.${c}`))).toEqual([]);
  });

  it("every success message returned by a Server Action has a success.* message", () => {
    const missing: string[] = [];
    for (const [file, text] of sources) {
      if (!file.endsWith("actions.ts")) continue;
      for (const block of all(/return \{([^}]*)\}/g, text)) {
        for (const c of all(/message: "([A-Za-z_]+)"/g, block)) if (!fr.has(`success.${c}`)) missing.push(`${c} (${file})`);
        for (const p of all(/message: `([^`]+)`/g, block)) {
          const re = patternRegExp(`success.${p.replace(/\$\{[^}]+\}/g, "*")}`);
          if (![...fr.keys()].some((k) => re.test(k))) missing.push(`${p} (${file})`);
        }
      }
      for (const c of all(/message: (?:\w+ === "\w+" \? )?"([A-Za-z_]+)" : "([A-Za-z_]+)"/g, text)) if (!fr.has(`success.${c}`)) missing.push(c);
    }
    expect(missing).toEqual([]);
  });
});
