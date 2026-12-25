import type { FullConfig } from "@playwright/test";

/** Fails fast with an actionable message when the target server is not running. */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL ?? "http://localhost:3100";
  try {
    const res = await fetch(new URL("/api/health", baseURL));
    if (!res.ok) throw new Error(`health returned ${res.status}`);
  } catch (error) {
    throw new Error(
      `E2E target ${baseURL} is not reachable (${(error as Error).message}). ` +
        "Build and start the app first — see docs/TESTING.md (End-to-end tests).",
    );
  }
}
