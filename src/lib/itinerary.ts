import { addDays, daysBetween } from "./dates";
import { db } from "./db";
import { UserError } from "./errors";
import { changedElsewhere, type Trip } from "./trips";

export const categories = {
  attraction: "Attraction", restaurant: "Restaurant", accommodation: "Accommodation", transportation: "Transportation",
  shopping: "Shopping", entertainment: "Entertainment", outdoor: "Outdoor activity", other: "Other",
} as const;
export type Category = keyof typeof categories;
export const modes = { flight: "Flight", train: "Train", bus: "Bus", metro: "Metro or tram", cable: "Cable car or lift", car: "Car or taxi", boat: "Boat", motorbike: "Motorbike", walk: "On foot", other: "Other" } as const;
export type Mode = keyof typeof modes;

type Text = string | null;
export type Details = { booking_reference?: Text; website_url?: Text; phone?: Text; mode?: Mode; from_place?: Text; to_place?: Text; service_number?: Text };
export type ItemFields = { title: string; category: Category; description: Text; notes: Text; location: Text; start_time: Text; end_time: Text; destination_id: Text;
  estimated_cost: number | null; estimated_currency: Text; booked: boolean | null };
export type Item = ItemFields & { id: string; itinerary_id: string; position: number; version: number; day: string; details: Details };
type Row = Omit<Item, "day" | "details"> & { activities: Details | null; accommodations: Details | null; transportation: Details | null };

const contact = "booking_reference,website_url,phone";
const columns = `id,day,itinerary_items!item_day_same_trip(id,itinerary_id,title,category,description,notes,location,start_time,end_time,destination_id,estimated_cost,estimated_currency,booked,position,version,
  activities(${contact}),accommodations(${contact}),transportation(mode,from_place,to_place,service_number,booking_reference))`.replace(/\s+/g, "");

/** Every activity of a trip, in day and then plan order. */
export async function listItems(tripId: string): Promise<Item[]> {
  const { data, error } = await db.from("itineraries").select(columns).eq("trip_id", tripId).is("deleted_at", null).is("itinerary_items.deleted_at", null);
  if (error) throw error;
  return (data as unknown as { day: string; itinerary_items: Row[] }[])
    .flatMap(({ day, itinerary_items }) => itinerary_items.map(({ activities, accommodations, transportation, ...item }) => ({
      ...item, day, start_time: item.start_time?.slice(0, 5) ?? null, end_time: item.end_time?.slice(0, 5) ?? null,
      estimated_cost: item.estimated_cost === null ? null : Number(item.estimated_cost),
      details: transportation ?? accommodations ?? activities ?? {},
    })))
    .sort((a, b) => a.day.localeCompare(b.day) || a.position - b.position);
}

export async function saveItem(tripId: string, item: Item | null, day: string, fields: ItemFields, details: Details) {
  const { error } = await db.rpc("save_item", { trip: tripId, item: item?.id ?? crypto.randomUUID(), expected: item?.version ?? null, on_day: day, fields, details });
  if (error?.code === "TS409") throw new UserError(changedElsewhere);
  if (error) throw error;
}
export async function deleteItem(item: Item) {
  const { data, error } = await db.from("itinerary_items").update({ deleted_at: new Date().toISOString() }).eq("id", item.id).eq("version", item.version).select("id");
  if (error) throw error;
  if (!data.length) throw new UserError(changedElsewhere);
}
/** Moves an activity one place within its day. */
export async function moveItem(dayItems: Item[], index: number, by: -1 | 1) {
  const ids = dayItems.map((item) => item.id);
  [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
  const { error } = await db.rpc("reorder_items", { itinerary: dayItems[index].itinerary_id, ids });
  if (error) throw error;
}

export type PlanDay = { date: string; number: number | null; items: Item[] };

/** Each day of the trip, plus any day outside its dates that still has activities. */
export function planDays(trip: Pick<Trip, "start_date" | "end_date">, items: Item[]): PlanDay[] {
  const dates = new Set(items.map((item) => item.day));
  const { start_date: start, end_date } = trip;
  const end = end_date ?? start;
  if (start && end) for (let day = 0; day <= Math.min(daysBetween(start, end), 365); day += 1) dates.add(addDays(start, day));
  return [...dates].sort().map((date) => ({
    date, items: items.filter((item) => item.day === date),
    number: start && end && date >= start && date <= end ? daysBetween(start, date) + 1 : null,
  }));
}

/** "08:00 – 09:30". An end before the start means the next day, as on a night bus. */
export function timeRange({ start_time: start, end_time: end }: Pick<Item, "start_time" | "end_time">) {
  if (!start) return null;
  return end ? `${start} – ${end}${end < start ? " next day" : ""}` : start;
}

/** Accepts "example.com" as well as a full address. Anything that isn't a web address is refused. */
export function readWebsite(text: string): string | null {
  const value = text.trim();
  if (!value) return null;
  const address = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  if (!URL.canParse(address) || !new URL(address).hostname.includes(".")) throw new UserError("Check the website address. It should look like example.com.");
  return address;
}
