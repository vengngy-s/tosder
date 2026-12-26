import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { isConfigured } from "./env";
import { AppError } from "./errors";
import { createUser, findUser, type CurrentUser } from "./users";

/** The signed-in user, or null. Cached for the length of one request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (!isConfigured("clerk") || !isConfigured("database")) return null;
  const { userId } = await auth();
  if (!userId) return null;
  const db = getDb();
  const existing = await findUser(db, userId);
  if (existing) return existing;
  const profile = await currentUser();
  const email = profile?.primaryEmailAddress?.emailAddress;
  if (!profile || !email) return null;
  return createUser(db, {
    clerkId: userId,
    email,
    name: profile.fullName || profile.username || email.split("@")[0],
    avatarUrl: profile.imageUrl || null,
  });
});

/** For pages: sends visitors to sign in. */
export async function requireUser(): Promise<CurrentUser> {
  if (!isConfigured("clerk") || !isConfigured("database")) redirect("/setup");
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}

/** For API routes: returns a 401 response. */
export async function requireApiUser(): Promise<CurrentUser> {
  if (!isConfigured("clerk") || !isConfigured("database")) {
    throw new AppError("unavailable", "Tosder isn't fully set up yet.");
  }
  const user = await getCurrentUser();
  if (!user) throw new AppError("unauthenticated", "Please sign in first.");
  return user;
}
