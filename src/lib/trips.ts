import type { CoverPhoto } from "./covers";
import { db } from "./db";
import { UserError } from "./errors";

export type Visibility = "private" | "invite_only" | "public";
export type Destination = { id: string; name: string; description: string | null; country_code: string | null; address: string | null; position: number; version: number };
export type Trip = {
  id: string; owner_id: string; title: string; description: string | null; country_code: string | null;
  start_date: string | null; end_date: string | null; visibility: Visibility; show_plan: boolean; cover_photo: CoverPhoto | null; cover_file: string | null; currency: string; version: number; created_at: string; updated_at: string;
  destinations: Destination[];
  /** Everyone except the owner. */
  trip_members: { user_id: string }[];
};
export type TripDetails = Pick<Trip, "title" | "description" | "country_code" | "start_date" | "end_date">;
/** Who can see a trip, and whether a public one also shows its places and daily plan. */
export type Shown = { visibility: Visibility; show_plan: boolean };
export type DestinationDetails = Pick<Destination, "name" | "description" | "country_code" | "address">;

export const visibilities: { value: Visibility; label: string; text: string }[] = [
  { value: "private", label: "Private", text: "Only you and people you invite." },
  { value: "invite_only", label: "Invite Only", text: "You and people who join with your link." },
  { value: "public", label: "Public", text: "Anyone can find it in Explore. They see its cover, title, description, country, dates and your name. Never your budget, expenses, chat or who travels with you." },
];
export const visibilityLabel = (value: Visibility) => visibilities.find((item) => item.value === value)!.label;

const columns = `id,owner_id,title,description,country_code,start_date,end_date,visibility,show_plan,cover_photo,cover_file,currency,version,created_at,updated_at,
  destinations!destinations_trip_id_fkey(id,name,description,country_code,address,position,version),trip_members(user_id)`.replace(/\s+/g, "");
export const changedElsewhere = "Someone else changed this while you were editing. Refresh the page to see the latest version, then try again.";

function tidy(trip: Trip): Trip {
  return { ...trip, destinations: [...trip.destinations].sort((a, b) => a.position - b.position) };
}

/** Every trip this person can open: their own and the ones they joined. */
export async function listTrips(): Promise<Trip[]> {
  const { data, error } = await db.from("trips").select(columns).is("deleted_at", null).is("destinations.deleted_at", null);
  if (error) throw error;
  return (data as unknown as Trip[]).map(tidy);
}

/** The trip, who owns it, and what this person may do. The database enforces the same limits. */
export async function getTripAccess(id: string, userId: string) {
  const trip = await getTrip(id);
  if (!trip) return null;
  const [owner, membership] = await Promise.all([
    db.from("user_profiles").select("display_name").eq("user_id", trip.owner_id).maybeSingle(),
    db.from("trip_members").select("role").eq("trip_id", id).eq("user_id", userId).maybeSingle(),
  ]);
  const isOwner = trip.owner_id === userId;
  return { trip, isOwner, canEdit: isOwner || membership.data?.role === "editor", ownerName: isOwner ? "You" : String(owner.data?.display_name ?? "Unknown") };
}

/** Null when the trip doesn't exist or this person may not see it. */
export async function getTrip(id: string): Promise<Trip | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db.from("trips").select(columns).eq("id", id).is("deleted_at", null).is("destinations.deleted_at", null).maybeSingle();
  if (error) throw error;
  return data ? tidy(data as unknown as Trip) : null;
}

export async function createTrip(ownerId: string, trip: TripDetails & Shown) {
  const id = crypto.randomUUID();
  const { error } = await db.from("trips").insert({ id, owner_id: ownerId, ...trip });
  if (error) throw error;
  return id;
}

/** Saves only if nobody changed the trip since it was opened. */
export async function updateTrip(trip: Trip, changes: Partial<TripDetails & Shown & Pick<Trip, "cover_photo" | "cover_file"> & { deleted_at: string }>) {
  const { data, error } = await db.from("trips").update(changes).eq("id", trip.id).eq("version", trip.version).select("id");
  if (error) throw error;
  if (!data.length) throw new UserError(changedElsewhere);
}
export const deleteTrip = (trip: Trip) => updateTrip(trip, { deleted_at: new Date().toISOString() });

export async function addDestination(trip: Trip, details: DestinationDetails) {
  const position = Math.max(0, ...trip.destinations.map((item) => item.position)) + 1;
  const { error } = await db.from("destinations").insert({ id: crypto.randomUUID(), trip_id: trip.id, position, ...details });
  if (error) throw error;
}
export async function updateDestination(item: Destination, changes: Partial<DestinationDetails & { deleted_at: string }>) {
  const { data, error } = await db.from("destinations").update(changes).eq("id", item.id).eq("version", item.version).select("id");
  if (error) throw error;
  if (!data.length) throw new UserError(changedElsewhere);
}
export async function moveDestination(trip: Trip, index: number, by: -1 | 1) {
  const ids = trip.destinations.map((item) => item.id);
  [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
  const { error } = await db.rpc("reorder_destinations", { trip: trip.id, ids });
  if (error) throw error;
}
