/**
 * DESTRUCTIVE — empties every application table of the LOCAL development database (schema and
 * migrations are kept). Used to start over before `npm run db:seed:reference && npm run db:seed:dev`.
 *
 *   npm run db:reset:dev -- --yes
 *
 * Refuses to run in production, on a non-local database host, or without `--yes`.
 */
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

async function main() {
  const url = process.env.DATABASE_MIGRATION_URL;
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to reset with NODE_ENV=production.");
  if (!url) throw new Error("DATABASE_MIGRATION_URL is not set.");
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) throw new Error(`Refusing to reset a non-local database (${host}).`);
  if (!process.argv.includes("--yes")) throw new Error("This deletes ALL data of the local dev database. Re-run with --yes to confirm.");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const tables = await sql<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
    const list = tables.map((t) => `"${t.tablename}"`).join(", ");
    await sql.unsafe(`
      ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_no_truncate;
      TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE;
      ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_no_truncate;
    `);
    console.log(`Emptied ${tables.length} tables of the local database.`);
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
