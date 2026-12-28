import type { CoverPhoto } from "./covers";
import { db } from "./db";
import { UserError } from "./errors";
import type { Category, Mode } from "./itinerary";

export type PublicTrip = {
  id: string; title: string; description: string | null; country_code: string | null; start_date: string | null; end_date: string | null; show_plan: boolean; cover_photo: CoverPhoto | null; cover_file: string | null;
  traveller_id: string; traveller: string; copies: number; destinations: { name: string; country_code: string | null; description: string | null }[];
};
export type PublicItem = {
  id: string; day: number; title: string; category: Category; start_time: string | null; end_time: string | null; place: string | null; description: string | null; location: string | null;
  mode: Mode | null; from_place: string | null; to_place: string | null;
};
export type Traveller = { name: string; bio: string | null; trips: PublicTrip[] };
export type Search = { words: string; country: string; popular: boolean };

const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);
async function run<T>(name: string, values: object = {}): Promise<T> {
  const { data, error } = await db.rpc(name as never, values as never);
  if (error?.code === "TS400") throw new UserError(error.message);
  if (error) throw error;
  return data as T;
}

const pageSize = 24;
export async function exploreTrips({ words, country, popular }: Search, skip = 0) {
  const list = await run<PublicTrip[]>("explore_trips", { popular, skip, ...(words.trim() && { words: words.trim().slice(0, 100) }), ...(country && { country }) });
  return { list, more: list.length === pageSize };
}
export const exploreCountries = () => run<{ country_code: string; trips: number }[]>("explore_countries");
/** Null when the trip isn't public. */
export const openPublicTrip = async (id: string) => (isId(id) ? run<(PublicTrip & { items: PublicItem[] }) | null>("open_public_trip", { trip: id }) : null);
export const openTraveller = async (id: string) => (isId(id) ? run<Traveller | null>("open_traveller", { person: id }) : null);
export const copyTrip = (source: string, copy: string, starts: string) => run<null>("copy_trip", { source, copy, starts });

export const reasons = [["offensive", "It is offensive or harmful"], ["private", "It shows someone's private information"], ["spam", "It is an advert or spam"], ["other", "Something else"]] as const;
export const reportTrip = (trip: string, reason: string, note: string) => run<null>("report_trip", { trip, reason, note });

/** Activities by day, in order. Days with nothing in them are left out. */
export function byDay(items: PublicItem[]) {
  const days = new Map<number, PublicItem[]>();
  for (const item of items) days.set(item.day, [...(days.get(item.day) ?? []), item]);
  return [...days].sort(([a], [b]) => a - b);
}
