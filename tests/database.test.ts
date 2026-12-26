import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { createUser } from "@/server/users";
import { addTrip, addUser, testDb, type TestDb } from "./db";

let db: TestDb;
let owner: string;
let friend: string;
beforeAll(async () => {
  db = await testDb();
  owner = (await addUser(db, "owner")).id;
  friend = (await addUser(db, "friend")).id;
});

/** Drizzle wraps database errors, so the constraint name is on the cause. */
async function failsWith(work: Promise<unknown>, text: string) {
  const error = await work.then(() => null, (e: Error) => e);
  expect(error, `expected failure: ${text}`).not.toBeNull();
  expect(`${error!.message} ${(error!.cause as Error | undefined)?.message}`).toContain(text);
}

describe("users", () => {
  it("creates one record when first sign-in requests arrive together", async () => {
    const identity = { clerkId: "clerk_twice", email: "twice@example.com", name: "Twice", avatarUrl: null };
    const [a, b] = await Promise.all([createUser(db, identity), createUser(db, identity)]);
    expect(a.id).toBe(b.id);
  });
});

describe("trips", () => {
  it("is private and in USD by default", async () => {
    expect(await addTrip(db, owner)).toMatchObject({ visibility: "private", currency: "USD", version: 1 });
  });
  it("rejects a return date before departure", async () => {
    await failsWith(addTrip(db, owner, { startDate: "2027-02-10", endDate: "2027-02-01" }), "trips_dates_ordered");
  });
  it("raises the version on each edit", async () => {
    const trip = await addTrip(db, owner);
    const [edited] = await db.update(s.trips).set({ title: "Kep" }).where(eq(s.trips.id, trip.id)).returning();
    expect(edited.version).toBe(2);
    expect(edited.updatedAt.getTime()).toBeGreaterThan(trip.updatedAt.getTime());
  });
  it("keeps itinerary items in the same trip as their day", async () => {
    const [one, two] = [await addTrip(db, owner), await addTrip(db, owner)];
    const [day] = await db.insert(s.itineraries).values({ tripId: one.id, day: "2027-01-01" }).returning();
    await failsWith(
      db.insert(s.itineraryItems).values({ tripId: two.id, itineraryId: day.id, title: "Bokor" }),
      "itinerary_items_day_fk",
    );
  });
  it("removes the trip's contents when it is deleted", async () => {
    const trip = await addTrip(db, owner);
    await db.insert(s.destinations).values({ tripId: trip.id, name: "Kampot" });
    await db.delete(s.trips).where(eq(s.trips.id, trip.id));
    expect(await db.select().from(s.destinations).where(eq(s.destinations.tripId, trip.id))).toHaveLength(0);
  });
});

describe("expenses", () => {
  const save = (tripId: string, amount: string, rows: { userId: string; paidAmount?: string; owedAmount?: string }[]) =>
    db.transaction(async (tx) => {
      const [expense] = await tx.insert(s.expenses).values({
        tripId, amount, description: "Dinner", paidOn: "2027-01-01", createdBy: owner, splitMethod: "equal",
      }).returning();
      if (rows.length) {
        await tx.insert(s.expenseContributions).values(rows.map((row) => ({ ...row, expenseId: expense.id })));
      }
      return expense;
    });

  it("accepts a split that adds up", async () => {
    const trip = await addTrip(db, owner);
    const expense = await save(trip.id, "30.01", [
      { userId: owner, paidAmount: "30.01", owedAmount: "15.01" },
      { userId: friend, owedAmount: "15.00" },
    ]);
    expect(expense.amount).toBe("30.01");
  });
  it("rejects a split that is one cent off", async () => {
    const trip = await addTrip(db, owner);
    await failsWith(save(trip.id, "30.01", [{ userId: owner, paidAmount: "30.01", owedAmount: "30.00" }]), "does not balance");
    expect(await db.select().from(s.expenses).where(eq(s.expenses.tripId, trip.id))).toHaveLength(0);
  });
  it("rejects an expense that nobody paid", async () => {
    const trip = await addTrip(db, owner);
    await failsWith(save(trip.id, "10.00", []), "does not balance");
  });
  it("can be deleted with its trip", async () => {
    const trip = await addTrip(db, owner);
    await save(trip.id, "5.00", [{ userId: owner, paidAmount: "5.00", owedAmount: "5.00" }]);
    await db.delete(s.trips).where(eq(s.trips.id, trip.id));
    expect(await db.select().from(s.expenses).where(eq(s.expenses.tripId, trip.id))).toHaveLength(0);
  });
});

it("never allows a public document", async () => {
  const trip = await addTrip(db, owner);
  await failsWith(
    db.insert(s.tripMedia).values({ tripId: trip.id, kind: "document", cloudinaryId: "x", isPublic: true }),
    "trip_media_documents_private",
  );
});

it("recognises a repeated offline change", async () => {
  const change = { id: crypto.randomUUID(), userId: owner, entity: "expense", entityId: crypto.randomUUID(), status: "applied" as const };
  await db.insert(s.syncOperations).values(change);
  expect(await db.insert(s.syncOperations).values(change).onConflictDoNothing().returning()).toHaveLength(0);
});
