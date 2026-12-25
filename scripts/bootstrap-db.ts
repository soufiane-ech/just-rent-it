/**
 * One-time bootstrap of a standard PostgreSQL 17 server (production VPS, staging, CI).
 * Creates the roles and the UTF-8 database, installs the extensions. Idempotent.
 *
 *   BOOTSTRAP_SUPERUSER_URL=postgres://postgres:<pw>@127.0.0.1:5432/postgres \
 *   BOOTSTRAP_DB=jri_prod \
 *   JRI_OWNER_PASSWORD=<random> JRI_APP_PASSWORD=<random> \
 *   npm run db:bootstrap
 *
 * Then set DATABASE_MIGRATION_URL (jri_owner) and DATABASE_URL (jri_app) and run
 * `npm run db:migrate`. Local development uses `npm run db:local` instead.
 *
 * Roles:
 *   jri_owner     owns the schema and runs migrations; never used by the running app.
 *   jri_app_role  NOLOGIN group; the migrations grant it DML only.
 *   jri_app       runtime login (member of jri_app_role), subject to row-level security.
 */
import postgres from "postgres";

function required(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`${name} is required (see the header of scripts/bootstrap-db.ts).`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const superUrl = required("BOOTSTRAP_SUPERUSER_URL");
  const db = required("BOOTSTRAP_DB");
  const ownerPassword = required("JRI_OWNER_PASSWORD");
  const appPassword = required("JRI_APP_PASSWORD");
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(db)) throw new Error("BOOTSTRAP_DB must be a simple lowercase identifier");
  if (ownerPassword.length < 16 || appPassword.length < 16) throw new Error("Use passwords of at least 16 characters");

  const admin = postgres(superUrl, { max: 1, onnotice: () => {} });
  try {
    const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
    const roles = new Set((await admin`SELECT rolname FROM pg_roles WHERE rolname IN ('jri_owner','jri_app_role','jri_app')`).map((r) => r.rolname as string));
    if (!roles.has("jri_owner")) await admin.unsafe(`CREATE ROLE jri_owner LOGIN PASSWORD ${lit(ownerPassword)}`);
    if (!roles.has("jri_app_role")) await admin.unsafe(`CREATE ROLE jri_app_role NOLOGIN`);
    if (!roles.has("jri_app")) await admin.unsafe(`CREATE ROLE jri_app LOGIN PASSWORD ${lit(appPassword)} IN ROLE jri_app_role`);
    const exists = await admin`SELECT 1 FROM pg_database WHERE datname = ${db}`;
    if (exists.length === 0) {
      // UTF-8 is mandatory (Arabic content); the C collation keeps behaviour identical everywhere.
      await admin.unsafe(`CREATE DATABASE ${db} OWNER jri_owner ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
    }
  } finally {
    await admin.end();
  }

  const url = new URL(superUrl);
  url.pathname = `/${db}`;
  const conn = postgres(url.toString(), { max: 1, onnotice: () => {} });
  try {
    // Extensions need a superuser; the migrations also declare them with IF NOT EXISTS.
    await conn.unsafe(`
      CREATE EXTENSION IF NOT EXISTS pg_trgm;
      CREATE EXTENSION IF NOT EXISTS btree_gist;
      CREATE EXTENSION IF NOT EXISTS citext;
      GRANT CONNECT ON DATABASE ${db} TO jri_app_role;
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    `);
  } finally {
    await conn.end();
  }
  console.log(`Database "${db}" ready. Roles: jri_owner (migrations), jri_app (runtime). Next: npm run db:migrate`);
}

main().catch((err) => {
  console.error("Bootstrap failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
