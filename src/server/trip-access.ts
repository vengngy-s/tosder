import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "@/db";
import { tripMembers, trips } from "@/db/schema";
import { AppError } from "./errors";
import { can, type TripAction, type TripRole } from "./permissions";

export async function getTripRole(db: Database, tripId: string, userId: string): Promise<TripRole | null> {
  const [row] = await db
    .select({ ownerId: trips.ownerId, role: tripMembers.role })
    .from(trips)
    .leftJoin(tripMembers, and(eq(tripMembers.tripId, trips.id), eq(tripMembers.userId, userId)))
    .where(and(eq(trips.id, tripId), isNull(trips.deletedAt)));
  if (!row) return null;
  return row.ownerId === userId ? "owner" : row.role;
}

/**
 * The single gate for private trip data. Outsiders get "not found", so they
 * can't tell that a private trip exists. Public trips are also refused here:
 * public pages use a separate query that selects only public fields.
 */
export async function requireTripAccess(
  db: Database, tripId: string, userId: string, action: TripAction,
): Promise<TripRole> {
  const role = await getTripRole(db, tripId, userId);
  if (!role) throw new AppError("not_found", "Trip not found.");
  if (!can(role, action)) throw new AppError("forbidden", "You don't have permission to do that in this trip.");
  return role;
}
