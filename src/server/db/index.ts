import "server-only";
import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbOrTx = Database | Tx;

const globalForDb = globalThis as unknown as { __jriSql?: postgres.Sql; __jriDb?: Database };

function create(): Database {
  const client =
    globalForDb.__jriSql ??
    postgres(env().DATABASE_URL, {
      max: env().DATABASE_POOL_MAX,
      idle_timeout: 30,
      connect_timeout: 10,
      onnotice: () => {},
      connection: { application_name: "just-rent-it", timezone: "UTC" },
    });
  globalForDb.__jriSql = client;
  return drizzle(client, { schema, casing: "snake_case" });
}

export const db: Database = globalForDb.__jriDb ?? create();
if (process.env.NODE_ENV !== "production") globalForDb.__jriDb = db;

export type RlsContext = { userId: string | null; context: "user" | "system" | "moderation" };

/**
 * Runs `fn` in a transaction where row-level security settings are applied. Every access to
 * RLS-protected tables (conversations, participants, messages, notifications, verification
 * documents) MUST go through this helper; outside it, those rows are invisible.
 */
export async function withRls<T>(ctx: RlsContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await applyRls(tx, ctx);
    return fn(tx);
  });
}

export async function applyRls(tx: Tx, ctx: RlsContext) {
  await tx.execute(
    sql`select set_config('app.user_id', ${ctx.userId ?? ""}, true), set_config('app.context', ${ctx.context}, true)`,
  );
}

export { schema };
