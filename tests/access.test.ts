import { beforeAll, describe, expect, it } from "vitest";
import { tripMembers } from "@/db/schema";
import { parseChannel, tripChannel } from "@/lib/channels";
import { signUpload, uploadRequest } from "@/server/media";
import type { TripAction } from "@/server/permissions";
import { requireTripAccess } from "@/server/trip-access";
import { addTrip, addUser, testDb, type TestDb } from "./db";

let db: TestDb;
const ids: Record<string, string> = {};
let privateTrip: string;
let publicTrip: string;
let deletedTrip: string;

beforeAll(async () => {
  db = await testDb();
  for (const name of ["owner", "editor", "viewer", "outsider"]) ids[name] = (await addUser(db, name)).id;
  privateTrip = (await addTrip(db, ids.owner)).id;
  publicTrip = (await addTrip(db, ids.owner, { visibility: "public" })).id;
  deletedTrip = (await addTrip(db, ids.owner, { deletedAt: new Date() })).id;
  await db.insert(tripMembers).values([
    { tripId: privateTrip, userId: ids.editor },
    { tripId: privateTrip, userId: ids.viewer, role: "viewer" },
  ]);
});

const outcome = (trip: string, who: string, action: TripAction) =>
  requireTripAccess(db, trip, ids[who], action).then(() => "ok", (error) => error.code);

describe("trip permissions", () => {
  it.each([
    ["owner", "ok", "ok", "ok", "ok"],
    ["editor", "ok", "ok", "ok", "forbidden"],
    ["viewer", "ok", "ok", "forbidden", "forbidden"],
    ["outsider", "not_found", "not_found", "not_found", "not_found"],
  ])("%s", async (who, ...expected) => {
    const actual = [];
    for (const action of ["view", "chat", "edit", "manage"] as const) actual.push(await outcome(privateTrip, who, action));
    expect(actual).toEqual(expected);
  });
  it("keeps outsiders away from the full data of a public trip", async () => {
    expect(await outcome(publicTrip, "outsider", "view")).toBe("not_found");
  });
  it("hides deleted trips, even from the owner", async () => {
    expect(await outcome(deletedTrip, "owner", "view")).toBe("not_found");
  });
});

describe("live channels", () => {
  it("accepts only well-formed private names", () => {
    expect(parseChannel(tripChannel(privateTrip))).toEqual({ type: "trip", id: privateTrip });
    for (const name of ["trip-1", "private-trip-1", `presence-trip-${privateTrip}`, `private-trip-${privateTrip}-x`]) {
      expect(parseChannel(name)).toBeNull();
    }
  });
});

describe("uploads", () => {
  const file = { tripId: "7f1b0f0e-8f5e-4c55-9d0e-0d7ad3a0a111", kind: "photo", format: "JPG", bytes: 1000 };
  it("checks type and size", () => {
    expect(uploadRequest.safeParse(file).success).toBe(true);
    expect(uploadRequest.safeParse({ ...file, format: "exe" }).success).toBe(false);
    expect(uploadRequest.safeParse({ ...file, format: "svg" }).success).toBe(false);
    expect(uploadRequest.safeParse({ ...file, bytes: 11 * 1024 * 1024 }).success).toBe(false);
  });
  it("signs a private upload without exposing the secret", () => {
    const signed = signUpload({ tripId: file.tripId, kind: "document" }, {
      CLOUDINARY_CLOUD_NAME: "demo", CLOUDINARY_API_KEY: "key", CLOUDINARY_API_SECRET: "top-secret",
    });
    expect(signed.fields.type).toBe("authenticated");
    expect(signed.fields.folder).toContain(file.tripId);
    expect(JSON.stringify(signed)).not.toContain("top-secret");
  });
});
