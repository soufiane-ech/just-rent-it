/**
 * Starts the production build (`output: "standalone"`) the way it runs on the server:
 *   1. copies .next/static (and public/ if present) next to .next/standalone/server.js,
 *   2. runs `node .next/standalone/server.js` with the current environment.
 *
 * Environment variables are NOT read from .env files here. Locally:
 *   node --env-file=.env.local scripts/start-standalone.mjs
 * In production, systemd provides them (EnvironmentFile=, see docs/DEPLOYMENT.md).
 */
import { spawn } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
if (!existsSync(path.join(standalone, "server.js"))) {
  console.error("No standalone build found. Run `npm run build` first.");
  process.exit(1);
}
const staticTarget = path.join(standalone, ".next", "static");
rmSync(staticTarget, { recursive: true, force: true });
cpSync(path.join(root, ".next", "static"), staticTarget, { recursive: true });
if (existsSync(path.join(root, "public"))) cpSync(path.join(root, "public"), path.join(standalone, "public"), { recursive: true });

// Relative storage paths must keep pointing at the project, not at .next/standalone.
const env = { ...process.env, NODE_ENV: "production" };
if (env.STORAGE_LOCAL_DIR && !path.isAbsolute(env.STORAGE_LOCAL_DIR)) env.STORAGE_LOCAL_DIR = path.resolve(root, env.STORAGE_LOCAL_DIR);

const child = spawn(process.execPath, [path.join(standalone, "server.js")], { stdio: "inherit", env });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
