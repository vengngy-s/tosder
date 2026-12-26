import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { env } from "@/server/env";
import * as schema from "./schema";

/** Accepts the app connection, a transaction, or the in-memory test database. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

function connect() {
  const pool = new Pool({ connectionString: env("database").DATABASE_URL, max: 5 });
  // Lets Vercel close idle connections before it suspends the function.
  attachDatabasePool(pool);
  return drizzle({ client: pool, schema });
}

const store = globalThis as typeof globalThis & { tosderDb?: ReturnType<typeof connect> };

/** Connects on first use, so builds don't need a database. */
export function getDb(): Database {
  store.tosderDb ??= connect();
  return store.tosderDb;
}
