/**
 * Local development PostgreSQL server (no Docker required).
 *
 * Runs a real PostgreSQL 17 cluster from the official binaries shipped by `embedded-postgres`.
 * Data lives in ./.local/pg (git-ignored). This is a DEVELOPMENT tool only: production uses a
 * managed or self-hosted PostgreSQL configured via DATABASE_URL (see docs/DEPLOYMENT.md).
 *
 * It creates:
 *  - databases `jri_dev` and `jri_test`
 *  - `jri_owner`: owns the schema and runs migrations
 *  - `jri_app`:   the runtime login used by the application (DML only, subject to RLS)
 */
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

const PORT = Number(process.env.LOCAL_PG_PORT ?? 54329);
const SUPERUSER_PASSWORD = process.env.LOCAL_PG_SUPERUSER_PASSWORD ?? "local-superuser-dev-only";
const OWNER_PASSWORD = process.env.LOCAL_PG_OWNER_PASSWORD ?? "local-owner-dev-only";
const APP_PASSWORD = process.env.LOCAL_PG_APP_PASSWORD ?? "local-app-dev-only";
const dataDir = path.resolve(".local/pg");

/** True when something already accepts TCP connections on the port (e.g. a cluster left running). */
async function portInUse(port: number): Promise<boolean> {
  const net = await import("node:net");
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port }, () => {
      socket.end();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
  });
}

async function main() {
  if (await portInUse(PORT)) {
    console.log(`Port ${PORT} is already in use: the local PostgreSQL is probably already running.`);
    console.log("Nothing to do. If it is another program, set LOCAL_PG_PORT and update .env.local.");
    return;
  }
  const firstRun = !fs.existsSync(path.join(dataDir, "PG_VERSION"));
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: SUPERUSER_PASSWORD,
    port: PORT,
    persistent: true,
    // UTF-8 is mandatory (Arabic content). The C locale keeps behaviour identical across OSes.
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
    onError: (e: unknown) => console.error("[postgres]", e),
  });

  if (firstRun) {
    console.log("Initialising local PostgreSQL cluster in", dataDir);
    await pg.initialise();
  }
  await pg.start();

  const admin = postgres({
    host: "127.0.0.1",
    port: PORT,
    user: "postgres",
    password: SUPERUSER_PASSWORD,
    database: "postgres",
    onnotice: () => {},
  });
  try {
    await admin.unsafe(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jri_owner') THEN
          CREATE ROLE jri_owner LOGIN PASSWORD '${OWNER_PASSWORD}';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jri_app_role') THEN
          CREATE ROLE jri_app_role NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jri_app') THEN
          CREATE ROLE jri_app LOGIN PASSWORD '${APP_PASSWORD}' IN ROLE jri_app_role;
        END IF;
      END $$;
    `);
    for (const db of ["jri_dev", "jri_test"]) {
      const exists = await admin`SELECT 1 FROM pg_database WHERE datname = ${db}`;
      if (exists.length === 0) {
        await admin.unsafe(`CREATE DATABASE ${db} OWNER jri_owner ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
        console.log("Created database", db);
      }
      const dbConn = postgres({
        host: "127.0.0.1",
        port: PORT,
        user: "postgres",
        password: SUPERUSER_PASSWORD,
        database: db,
        onnotice: () => {},
      });
      // Extensions require superuser; migrations also declare them with IF NOT EXISTS.
      await dbConn.unsafe(`
        CREATE EXTENSION IF NOT EXISTS pg_trgm;
        CREATE EXTENSION IF NOT EXISTS btree_gist;
        CREATE EXTENSION IF NOT EXISTS citext;
        GRANT CONNECT ON DATABASE ${db} TO jri_app_role;
      `);
      await dbConn.end();
    }
  } finally {
    await admin.end();
  }

  console.log(`\nLocal PostgreSQL ready on 127.0.0.1:${PORT}`);
  console.log(`  migrations: postgres://jri_owner:${OWNER_PASSWORD}@127.0.0.1:${PORT}/jri_dev`);
  console.log(`  app:        postgres://jri_app:${APP_PASSWORD}@127.0.0.1:${PORT}/jri_dev`);
  console.log("Press Ctrl+C to stop.\n");

  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  // Keep the process alive.
  setInterval(() => {}, 1 << 30);
}

main().catch((err) => {
  console.error("Could not start the local PostgreSQL:", err instanceof Error ? err.message : err);
  console.error(`Check that port ${PORT} is free and that .local/pg is not locked by another process.`);
  process.exit(1);
});
