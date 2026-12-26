import { eq } from "drizzle-orm";
import type { Database } from "@/db";
import { userPreferences, userProfiles, users } from "@/db/schema";

export type Identity = { clerkId: string; email: string; name: string; avatarUrl: string | null };
export type CurrentUser = { id: string; email: string; name: string; avatarUrl: string | null };

export async function findUser(db: Database, clerkId: string): Promise<CurrentUser | null> {
  const [row] = await db
    .select({ id: users.id, email: users.email, name: userProfiles.displayName, avatarUrl: userProfiles.avatarUrl })
    .from(users)
    .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(eq(users.clerkId, clerkId));
  return row ?? null;
}

/** Creates the internal record on first sign-in. Safe if two requests arrive together. */
export async function createUser(db: Database, identity: Identity): Promise<CurrentUser> {
  await db.transaction(async (tx) => {
    const [user] = await tx.insert(users)
      .values({ clerkId: identity.clerkId, email: identity.email })
      .onConflictDoUpdate({ target: users.clerkId, set: { email: identity.email } })
      .returning({ id: users.id });
    await tx.insert(userProfiles)
      .values({ userId: user.id, displayName: identity.name.slice(0, 80), avatarUrl: identity.avatarUrl })
      .onConflictDoNothing();
    await tx.insert(userPreferences).values({ userId: user.id }).onConflictDoNothing();
  });
  return (await findUser(db, identity.clerkId))!;
}
