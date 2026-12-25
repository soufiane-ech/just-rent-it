import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Unused variables are errors, except intentionally ignored ones prefixed with `_`.
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
      // Never log from client code; the server uses the structured logger (src/server/logger.ts).
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    // CLI scripts print to the terminal by design.
    files: ["scripts/**/*.ts", "src/instrumentation.ts", "src/server/logger.ts"],
    rules: { "no-console": "off" },
  },
  {
    // Images are pre-optimised WebP variants served from our own storage (see next.config.ts).
    rules: { "@next/next/no-img-element": "off" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "node_modules/**", "storage/**", ".local/**", "historical/**", "just-rent-it/**", "playwright-report/**", "test-results/**"]),
]);
