// Applies pending database migrations. Safe to run repeatedly.
// Vercel runs it before each production build; locally use `npm run db:migrate`.
import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const onVercel = Boolean(process.env.VERCEL);
if (!onVercel && existsSync(".env.local")) process.loadEnvFile(".env.local");

if (onVercel && process.env.VERCEL_ENV !== "production") {
  console.log("Migrations: skipped, because this is not a production build.");
  process.exit(0);
}

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
  console.log("Migrations: skipped, because no database is connected yet.");
  process.exit(onVercel ? 0 : 1);
}

const client = new pg.Client({ connectionString });
try {
  await client.connect();
  // Two deployments at once must not migrate together.
  await client.query("select pg_advisory_lock(727001)");
  await migrate(drizzle({ client }), { migrationsFolder: "src/db/migrations" });
  console.log("Migrations: the database is up to date.");
} catch (error) {
  console.error(`Migrations: failed. ${error.cause?.message ?? error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
