import { asset } from "./asset";
import { db } from "./db";
import { UserError } from "./errors";

export type Role = "editor" | "viewer";
export type Member = { user_id: string; name: string; role: Role | "owner" };
export type Invitation = { id: string; kind: "email" | "link"; email: string | null; role: Role; token: string; expires_at: string };
type Card = {
  id: string; kind: "email" | "link"; role: Role; trip_id: string; title: string; country_code: string | null; start_date: string | null; end_date: string | null;
  inviter: string; people: number; destinations: { name: string; country_code: string | null }[];
};
export type InvitationCard = Card;
export type OpenedInvitation = { state: "closed" } | (Card & { state: "open" | "joined" | "other_email"; email: string | null });

export const roles: { value: Role; label: string }[] = [{ value: "editor", label: "Can edit" }, { value: "viewer", label: "Can only view" }];
export const roleLabel = (role: Member["role"]) => (role === "owner" ? "Owner" : roles.find((item) => item.value === role)!.label);

/** Runs one of the database's invitation functions. Its TS400 messages are written for people. */
async function run<T = null>(name: string, values: object = {}): Promise<T> {
  const { data, error } = await db.rpc(name as never, values as never);
  if (error?.code === "TS400") throw new UserError(error.message);
  if (error) throw error;
  return data as T;
}

/** Everyone in the trip, owner first. The waiting invitations come back only for the owner. */
export async function loadPeople(tripId: string, ownerId: string): Promise<{ members: Member[]; invitations: Invitation[] }> {
  const [joined, invited] = await Promise.all([
    db.from("trip_members").select("user_id,role,joined_at").eq("trip_id", tripId).order("joined_at"),
    db.from("trip_invitations").select("id,kind,email,role,token,expires_at").eq("trip_id", tripId).eq("status", "pending").gt("expires_at", new Date().toISOString()).order("created_at"),
  ]);
  if (joined.error) throw joined.error;
  if (invited.error) throw invited.error;
  const rows = [{ user_id: ownerId, role: "owner" as const }, ...(joined.data as { user_id: string; role: Role }[])];
  const profiles = await db.from("user_profiles").select("user_id,display_name").in("user_id", rows.map((row) => row.user_id));
  if (profiles.error) throw profiles.error;
  const names = new Map((profiles.data as { user_id: string; display_name: string }[]).map((row) => [row.user_id, row.display_name]));
  return { members: rows.map(({ user_id, role }) => ({ user_id, role, name: names.get(user_id) ?? "Unknown" })), invitations: invited.data as unknown as Invitation[] };
}

export const inviteByEmail = (trip: string, address: string, may: Role) => run("invite_by_email", { trip, address, may });
export const makeJoinLink = (trip: string, may: Role) => run("make_join_link", { trip, may });
export const cancelInvitation = (invitation: string) => run("cancel_invitation", { invitation });
export const seeInvitation = (secret: string) => run<OpenedInvitation>("see_invitation", { secret });
export const myInvitations = () => run<{ waiting: number; invitations: InvitationCard[] }>("my_invitations");
/** Joins or declines, with the secret from a link or the invitation shown inside Tosder. Returns the trip. */
export const answerInvitation = (from: { secret: string } | { invitation: string }, accept: boolean) => run<string>("answer_invitation", { invitation: null, secret: null, ...from, accept });

export async function changeRole(tripId: string, userId: string, role: Role) {
  const { error } = await db.from("trip_members").update({ role }).eq("trip_id", tripId).eq("user_id", userId);
  if (error) throw error;
}
/** Used by the owner to remove someone, and by a member to leave. */
export async function removeMember(tripId: string, userId: string) {
  const { error } = await db.from("trip_members").delete().eq("trip_id", tripId).eq("user_id", userId);
  if (error) throw error;
}

/** The secret follows a #, so it is never sent to the website's server or to other sites. */
export const joinAddress = (token: string) => `${window.location.origin}${asset("/join/")}#${token}`;

const key = "tosder.invitation";
/** Remembers the invitation while someone signs in or creates an account. */
export const keepInvitation = (secret: string | null) => {
  try { if (secret) sessionStorage.setItem(key, secret); else sessionStorage.removeItem(key); } catch { /* They can open the link again. */ }
};
export const keptInvitation = () => { try { return sessionStorage.getItem(key); } catch { return null; } };

const pageKey = "tosder.page";
/** Remembers a public trip in the same way, so the person comes back to it. */
export const keepPublicTrip = (id: string | null) => {
  try { if (id) sessionStorage.setItem(pageKey, id); else sessionStorage.removeItem(pageKey); } catch { /* They can find it in Explore. */ }
};
/** Where to go after signing in. */
export function pageAfterSignIn() {
  const invitation = keptInvitation();
  if (invitation) return `/join#${invitation}`;
  let trip: string | null = null;
  try { trip = sessionStorage.getItem(pageKey); } catch { /* Nothing was remembered. */ }
  return trip ? `/explore/trip?id=${encodeURIComponent(trip)}` : "/dashboard";
}
