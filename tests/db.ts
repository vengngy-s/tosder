import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/db/schema";
import { createUser } from "@/server/users";

/** A real in-memory Postgres with the project's own migrations applied. */
export async function testDb() {
  const db = drizzle({ client: new PGlite(), schema });
  await migrate(db, { migrationsFolder: "src/db/migrations" });
  return db;
}
export type TestDb = Awaited<ReturnType<typeof testDb>>;

export const addUser = (db: TestDb, name: string) =>
  createUser(db, { clerkId: `clerk_${name}`, email: `${name}@example.com`, name, avatarUrl: null });

export async function addTrip(db: TestDb, ownerId: string, values: Partial<typeof schema.trips.$inferInsert> = {}) {
  const [trip] = await db.insert(schema.trips).values({ ownerId, title: "Kampot weekend", ...values }).returning();
  return trip;
}
