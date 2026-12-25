/**
 * Static extraction of translation keys used in `src/`.
 *
 * Finds translators created with `useTranslations(ns)` / `getTranslations(ns | { namespace })`
 * (including inside `await Promise.all([...])` destructuring and `loose(t)` wrappers) and records
 * every key passed to `t()`, `t.rich()`, `t.raw()`, `t.markup()` and `t.has()`.
 *
 * Keys built from template literals are reported as patterns (`status.product.*`), and keys that
 * cannot be resolved statically are reported as `dynamic` so they can be reviewed by hand.
 *
 * Used by `tests/unit/i18n.test.ts`; can also be run directly: `npx tsx scripts/i18n-keys.ts`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

export type KeyUse = {
  kind: "exact" | "pattern" | "dynamic";
  key: string;
  method: "call" | "rich" | "raw" | "markup" | "has";
  file: string;
  line: number;
  /** Names passed in the values argument, or null when it is absent or not an object literal. */
  values: string[] | null;
};

const TRANSLATOR_FACTORIES = new Set(["useTranslations", "getTranslations"]);
const METHODS = new Set(["rich", "raw", "markup", "has"]);

function listSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listSources(full));
    else if (/\.(ts|tsx)$/.test(entry) && !entry.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

function join(ns: string, key: string): string {
  return ns ? `${ns}.${key}` : key;
}

function stringValue(node: ts.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return null;
}

function unwrap(node: ts.Expression): ts.Expression {
  let n = node;
  for (;;) {
    if (ts.isAwaitExpression(n) || ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n)) {
      n = n.expression;
    } else return n;
  }
}

export function extractKeys(rootDir: string): KeyUse[] {
  const uses: KeyUse[] = [];
  for (const file of listSources(path.join(rootDir, "src"))) {
    const text = readFileSync(file, "utf8");
    if (!/useTranslations|getTranslations/.test(text)) continue;
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const rel = path.relative(rootDir, file).replace(/\\/g, "/");
    const scopes: Map<string, string>[] = [new Map()];

    const lookup = (name: string): string | undefined => {
      for (let i = scopes.length - 1; i >= 0; i--) {
        const v = scopes[i]!.get(name);
        if (v !== undefined) return v;
      }
      return undefined;
    };

    /** Namespace of an expression that evaluates to a translator, or undefined. */
    const translatorNamespace = (expr: ts.Expression): string | undefined => {
      const e = unwrap(expr);
      if (ts.isIdentifier(e)) return lookup(e.text);
      if (ts.isCallExpression(e) && ts.isIdentifier(e.expression)) {
        const callee = e.expression.text;
        if (TRANSLATOR_FACTORIES.has(callee)) {
          const arg = e.arguments[0];
          if (!arg) return "";
          const s = stringValue(arg);
          if (s !== null) return s;
          if (ts.isObjectLiteralExpression(arg)) {
            for (const p of arg.properties) {
              if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === "namespace") {
                return stringValue(p.initializer) ?? undefined;
              }
            }
            return "";
          }
          return undefined;
        }
        if (callee === "loose" && e.arguments[0]) return translatorNamespace(e.arguments[0]);
      }
      return undefined;
    };

    const bind = (name: ts.BindingName, init: ts.Expression | undefined) => {
      if (!init) return;
      if (ts.isIdentifier(name)) {
        const ns = translatorNamespace(init);
        if (ns !== undefined) scopes[scopes.length - 1]!.set(name.text, ns);
        return;
      }
      if (ts.isArrayBindingPattern(name)) {
        const inner = unwrap(init);
        if (ts.isCallExpression(inner) && inner.arguments[0] && ts.isArrayLiteralExpression(inner.arguments[0])) {
          const items = inner.arguments[0].elements;
          name.elements.forEach((el, i) => {
            if (ts.isBindingElement(el) && items[i]) bind(el.name, items[i]);
          });
        }
      }
    };

    const valuesOf = (node: ts.Node): string[] | null => {
      if (!ts.isCallExpression(node)) return null;
      const v = node.arguments[1];
      if (!v) return [];
      const o = unwrap(v);
      if (!ts.isObjectLiteralExpression(o)) return null;
      const names: string[] = [];
      for (const p of o.properties) {
        if (ts.isSpreadAssignment(p)) return null;
        if (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) names.push(p.name.text);
      }
      return names;
    };

    const record = (ns: string, method: KeyUse["method"], arg: ts.Expression | undefined, node: ts.Node) => {
      const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      const values = valuesOf(node);
      if (!arg) return;
      const a = unwrap(arg);
      const s = stringValue(a);
      if (s !== null) {
        uses.push({ kind: "exact", key: join(ns, s), method, file: rel, line, values });
        return;
      }
      if (ts.isTemplateExpression(a)) {
        let pattern = a.head.text;
        for (const span of a.templateSpans) pattern += `*${span.literal.text}`;
        uses.push({ kind: "pattern", key: join(ns, pattern), method, file: rel, line, values });
        return;
      }
      if (ts.isConditionalExpression(a)) {
        record(ns, method, a.whenTrue, node);
        record(ns, method, a.whenFalse, node);
        return;
      }
      uses.push({ kind: "dynamic", key: join(ns, a.getText(sf)), method, file: rel, line, values });
    };

    const visit = (node: ts.Node) => {
      const isScope = ts.isFunctionLike(node) || ts.isBlock(node) || ts.isSourceFile(node);
      if (isScope) scopes.push(new Map());
      if (ts.isVariableDeclaration(node)) bind(node.name, node.initializer);
      if (ts.isCallExpression(node)) {
        const callee = node.expression;
        if (ts.isPropertyAccessExpression(callee) && METHODS.has(callee.name.text)) {
          const ns = translatorNamespace(callee.expression);
          if (ns !== undefined) record(ns, callee.name.text as KeyUse["method"], node.arguments[0], node);
        } else if (!(ts.isIdentifier(callee) && (TRANSLATOR_FACTORIES.has(callee.text) || callee.text === "loose"))) {
          const ns = translatorNamespace(callee);
          if (ns !== undefined) record(ns, "call", node.arguments[0], node);
        }
      }
      ts.forEachChild(node, visit);
      if (isScope) scopes.pop();
    };
    visit(sf);
  }
  return uses;
}

/** Flattens a dictionary into dotted leaf paths. Arrays (used with `t.raw`) count as leaves. */
export function flattenMessages(obj: unknown, prefix = ""): Map<string, unknown> {
  const out = new Map<string, unknown>();
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const p = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === "object" && !Array.isArray(v)) {
        out.set(p, v);
        for (const [kk, vv] of flattenMessages(v, p)) out.set(kk, vv);
      } else out.set(p, v);
    }
  }
  return out;
}

/** Converts a key pattern (`status.*.title`) into a regular expression over dotted paths. */
export function patternRegExp(pattern: string): RegExp {
  const esc = pattern.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${esc.join("[^]+?")}$`);
}

if (process.argv[1] && /i18n-keys\.ts$/.test(process.argv[1])) {
  const uses = extractKeys(process.cwd());
  const mode = process.argv[2] ?? "summary";
  if (mode === "json") {
    console.log(JSON.stringify(uses, null, 2));
  } else if (mode === "missing") {
    const dict = flattenMessages(JSON.parse(readFileSync(path.join(process.cwd(), "messages/fr.json"), "utf8")));
    const keys = [...dict.keys()];
    const seen = new Set<string>();
    for (const u of uses) {
      const ok = u.kind === "exact" ? dict.has(u.key) : u.kind === "pattern" ? keys.some((k) => patternRegExp(u.key).test(k)) : true;
      const id = `${u.kind}:${u.key}`;
      if (!ok && !seen.has(id)) {
        seen.add(id);
        console.log(`${u.kind === "pattern" ? "PATTERN " : ""}${u.key}\t${u.file}:${u.line}`);
      }
    }
  } else {
    const exact = new Set(uses.filter((u) => u.kind === "exact").map((u) => u.key));
    console.log(`exact keys: ${exact.size}`);
    for (const u of uses.filter((x) => x.kind !== "exact")) console.log(`${u.kind}\t${u.key}\t${u.file}:${u.line}`);
  }
}
