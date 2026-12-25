/**
 * Applies database migrations with the schema-owner role (DATABASE_MIGRATION_URL).
 * Usage: npm run db:migrate            (uses .env.local / environment)
 *        npm run db:migrate -- --test  (uses TEST_DATABASE_MIGRATION_URL)
 */
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

export async function runMigrations(url: string) {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const [enc] = await client`SELECT pg_encoding_to_char(encoding) AS encoding FROM pg_database WHERE datname = current_database()`;
    if (enc?.encoding !== "UTF8") {
      throw new Error(`Database encoding must be UTF8 (found ${enc?.encoding}). Recreate the database with ENCODING 'UTF8'.`);
    }
    // pg_trgm, btree_gist and citext are "trusted" extensions: the database owner may create them.
    await client.unsafe(`
      CREATE EXTENSION IF NOT EXISTS pg_trgm;
      CREATE EXTENSION IF NOT EXISTS btree_gist;
    `);
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  } finally {
    await client.end();
  }
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/migrate.ts");
if (isDirectRun) {
  const useTest = process.argv.includes("--test");
  const url = useTest ? process.env.TEST_DATABASE_MIGRATION_URL : process.env.DATABASE_MIGRATION_URL;
  if (!url) {
    console.error(`${useTest ? "TEST_DATABASE_MIGRATION_URL" : "DATABASE_MIGRATION_URL"} is not set`);
    process.exit(1);
  }
  runMigrations(url)
    .then(() => console.log("Migrations applied."))
    .catch((err) => {
      console.error("Migration failed:", err);
      process.exit(1);
    });
}
