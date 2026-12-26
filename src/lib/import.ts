import { countries } from "./countries";
import { db } from "./db";
import { UserError } from "./errors";
import { categories, type Category, type Details, type Item, type ItemFields, type Mode, modes } from "./itinerary";
import { categoryFor, currencies, type ExpenseCategory, type Rate, readAmount } from "./money";

/** Reads trips from a spreadsheet. A sheet with "Trip" and "Activity" columns holds activities. A table with
 *  "Trip" and "First day" holds the trips' own details. Everything else in the file is ignored. */
export type Sheet = { sheet: string; data: unknown[][] };
type PlanItem = { id: string; day: string | null; fields: ItemFields; details: Details; paid: { amount: number; currency: string; paid_on: string | null } | null };
export type TripPlan = {
  id: string; title: string; description: string | null; currency: string; start_date: string | null; end_date: string | null;
  budgets: Record<string, number>; rates: Rate[]; destinations: { id: string; name: string; country_code: string | null }[]; items: PlanItem[];
  /** Errors stop a trip from being imported. Notes don't. */
  errors: string[]; notes: string[];
};

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value).trim());
const same = (value: unknown) => text(value).toLowerCase().replace(/\s+/g, " ");
const keyOf = <T extends string>(labels: Record<T, string>, value: unknown) => (Object.keys(labels) as T[]).find((key) => labels[key].toLowerCase() === same(value) || key === same(value));
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const otherNames: Record<string, string> = { "czech republic": "CZ", usa: "US", "united states of america": "US", uk: "GB", england: "GB", scotland: "GB", "south korea": "KR", turkey: "TR", holland: "NL", macau: "MO", "hong kong": "HK", burma: "MM" };
const countryCode = (name: string) => otherNames[name.toLowerCase()] ?? countries.find((country) => country.name.toLowerCase() === name.toLowerCase() || country.code === name)?.code ?? null;
const known = new Set([...currencies.common, ...currencies.others].map(({ code }) => code));

function readDate(value: unknown): string | null {
  if (!text(value)) return null;
  if (value instanceof Date && value.getUTCFullYear() > 1950) return value.toISOString().slice(0, 10);
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text(value));
  const words = /^(\d{1,2}) ([a-z]{3})[a-z]* (\d{4})$/i.exec(text(value));
  const [year, month, day] = iso ? iso.slice(1).map(Number) : words ? [Number(words[3]), months.indexOf(words[2].toLowerCase()) + 1, Number(words[1])] : [0, 0, 0];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1950 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new UserError(`"${value instanceof Date ? "the date" : text(value)}" isn't a date Tosder can read. Use a date like 2026-05-31.`);
  return date.toISOString().slice(0, 10);
}
function readTime(value: unknown): string | null {
  if (!text(value)) return null;
  if (value instanceof Date) return value.toISOString().slice(11, 16);
  if (typeof value === "number" && value >= 0 && value < 1) return new Date(Math.round(value * 1440) * 60_000).toISOString().slice(11, 16);
  const parts = /^(\d{1,2})[:.h](\d{2})(:\d{2})?$/.exec(text(value));
  if (!parts || Number(parts[1]) > 23 || Number(parts[2]) > 59) throw new UserError(`"${text(value)}" isn't a time. Use a time like 18:30.`);
  return `${parts[1].padStart(2, "0")}:${parts[2]}`;
}
function readMoney(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0 && value < 1e12) return Math.round(value * 100) / 100;
  if (same(value) === "free") return 0;
  try { return readAmount(text(value)); } catch { throw new UserError(`"${text(value)}" isn't an amount. Use a number like 24.50.`); }
}
function readCurrency(value: unknown, otherwise: string): string {
  const code = text(value).toUpperCase() || otherwise;
  if (!known.has(code)) throw new UserError(`"${text(value)}" isn't a currency code. Use a code like EUR.`);
  return code;
}

type Table = { sheet: string; header: string[]; rows: { number: number; cell: (name: string) => unknown; cells: unknown[] }[] };
function findTable({ sheet, data }: Sheet, names: string[]): Table | null {
  const at = data.findIndex((row) => names.every((name) => row.some((cell) => same(cell) === name)));
  if (at < 0) return null;
  const header = data[at].map(same);
  return { sheet, header, rows: data.slice(at + 1).map((cells, index) => ({ number: at + index + 2, cells, cell: (name) => cells[header.indexOf(name)] })) };
}

const budgetKeys: [RegExp, string][] = [[/^budget/, "total"], [/^food/, "food"], ...["accommodation", "transportation", "activities", "shopping", "entertainment", "fees", "other"].map((slug): [RegExp, string] => [new RegExp(`^${slug}`), slug])];

export function readPlans(sheets: Sheet[]): { trips: TripPlan[]; errors: string[] } {
  const trips = new Map<string, TripPlan>();
  const errors: string[] = [];
  const find = (name: string) => {
    const key = name.toLowerCase();
    if (!trips.has(key)) trips.set(key, { id: crypto.randomUUID(), title: name, description: null, currency: "", start_date: null, end_date: null, budgets: {}, rates: [], destinations: [], items: [], errors: [], notes: [] });
    return trips.get(key)!;
  };
  /** Runs one reading, and keeps its problem with the place it came from. */
  const reader = (trip: TripPlan, where: string) => <T>(read: () => T): T | null => {
    try { return read(); } catch (error) { if (!(error instanceof UserError)) throw error; trip.errors.push(`${where}: ${error.message}`); return null; }
  };

  for (const sheet of sheets) {
    const table = findTable(sheet, ["trip", "first day"]);
    for (const row of table?.rows ?? []) {
      const name = text(row.cell("trip"));
      if (!name) break;
      const trip = find(name);
      const attempt = reader(trip, `${table!.sheet}, row ${row.number}`);
      trip.start_date = attempt(() => readDate(row.cell("first day")));
      trip.end_date = attempt(() => readDate(row.cell("last day")));
      trip.description = text(row.cell("notes")) || null;
      const inHeader = table!.header.map((title) => /^budget.*\(([a-z]{3})\)/.exec(title)?.[1]).find(Boolean) ?? "";
      trip.currency = attempt(() => readCurrency(row.cell("main currency"), inHeader.toUpperCase() || "USD")) ?? "USD";
      table!.header.forEach((title, column) => {
        const slug = budgetKeys.find(([pattern]) => pattern.test(title))?.[1];
        const amount = slug ? attempt(() => readMoney(row.cells[column])) : null;
        if (slug && amount !== null) trip.budgets[slug] = amount;
        const pair = /^1 ([a-z]{3}) in ([a-z]{3})$/.exec(title)?.slice(1).map((code) => code.toUpperCase());
        if (!pair || !text(row.cells[column])) return;
        const rate = Number(row.cells[column]);
        if (rate > 0 && pair.every((code) => known.has(code)) && pair[0] !== pair[1]) trip.rates.push({ from_currency: pair[0], to_currency: pair[1], rate: Math.round(rate * 1e8) / 1e8 });
        else trip.errors.push(`${table!.sheet}, row ${row.number}: the rate "${text(row.cells[column])}" isn't a number above zero.`);
      });
    }
  }

  for (const sheet of sheets) {
    const table = findTable(sheet, ["trip", "activity"]);
    for (const { number, cells, cell } of table?.rows ?? []) {
      if (!cells.some((value) => text(value))) continue;
      const where = `${table!.sheet}, row ${number}`;
      const name = text(cell("trip"));
      if (!name) { errors.push(`${where}: this row has no trip name, so it will be left out.`); continue; }
      const trip = find(name);
      const attempt = reader(trip, where);
      const title = text(cell("activity"));
      if (!title) trip.errors.push(`${where}: this row has no activity name.`);
      if (title.length > 160) trip.errors.push(`${where}: the activity name is longer than 160 characters.`);

      const [country, city] = [text(cell("country")), text(cell("city"))];
      const code = country ? countryCode(country) : null;
      if (country && !code && !trip.notes.some((note) => note.includes(`"${country}"`))) trip.notes.push(`"${country}" isn't a country name Tosder knows, so its places will have no country.`);
      const place = city || country;
      let destination = trip.destinations.find((item) => item.name.toLowerCase() === place.toLowerCase() && item.country_code === code);
      if (place && !destination) trip.destinations.push(destination = { id: crypto.randomUUID(), name: place.slice(0, 160), country_code: code });

      const category: Category = keyOf(categories, cell("category")) ?? "other";
      if (text(cell("category")) && !keyOf(categories, cell("category"))) trip.notes.push(`${where}: "${text(cell("category"))}" isn't a category, so this will be under Other.`);
      const mode: Mode | undefined = keyOf(modes, cell("transport"));
      if (text(cell("transport")) && !mode) trip.notes.push(`${where}: "${text(cell("transport"))}" isn't a way to travel, so this will be saved as Other.`);
      const [spot, from, to] = ["place", "from", "to"].map((column) => text(cell(column)).slice(0, 200));
      const travel = category === "transportation";
      const route = [from, to].filter(Boolean).join(" → ");
      // Tosder keeps the way to travel on journeys only, so for other activities it goes in the notes.
      const remarks = [text(cell("notes")), !travel && mode && mode !== "walk" && mode !== "other" && `Getting there: ${modes[mode]}`].filter(Boolean).join("\n");
      const cost = attempt(() => readMoney(cell("estimated cost")));
      const paid = attempt(() => readMoney(cell("paid")));
      const main = trip.currency || "USD";
      const [start, end] = [attempt(() => readTime(cell("start"))), attempt(() => readTime(cell("end")))];
      const booked = { yes: true, booked: true, done: true, no: false, "to book": false }[same(cell("booked"))] ?? null;
      trip.items.push({
        id: crypto.randomUUID(), day: attempt(() => readDate(cell("date"))),
        fields: {
          title, category, description: null, notes: remarks.slice(0, 4000) || null, location: travel ? null : [spot, route].filter(Boolean).join(", ").slice(0, 300) || null,
          start_time: start ?? null, end_time: start ? end : null, destination_id: destination?.id ?? null, booked,
          estimated_cost: cost, estimated_currency: cost === null ? null : attempt(() => readCurrency(cell("currency"), main)),
        },
        details: travel ? { mode: mode ?? "other", from_place: from || null, to_place: to || spot || null } : {},
        paid: paid ? { amount: paid, currency: attempt(() => readCurrency(cell("paid currency"), main)) ?? main, paid_on: attempt(() => readDate(cell("date paid"))) } : null,
      });
    }
  }

  for (const trip of trips.values()) {
    trip.currency ||= "USD";
    if (trip.title.length > 120) trip.errors.push("The trip name is longer than 120 characters.");
    if (trip.start_date && trip.end_date && trip.end_date < trip.start_date) trip.errors.push("The last day is before the first day.");
    const days = trip.items.flatMap(({ day }) => day ?? []).sort();
    if (days.length) {
      trip.start_date = [days[0], trip.start_date ?? days[0]].sort()[0];
      trip.end_date = [days[days.length - 1], trip.end_date ?? ""].sort()[1];
    }
    const moment = ({ day, fields }: PlanItem) => `${day ?? "9999"} ${fields.start_time ?? "24:00"}`;
    trip.items.sort((a, b) => moment(a).localeCompare(moment(b)));
    // Places in the order they were reached, whatever the order of the sheets.
    const reached = (id: string) => trip.items.findIndex(({ fields }) => fields.destination_id === id);
    trip.destinations.sort((a, b) => reached(a.id) - reached(b.id));
    const undated = trip.items.length - days.length;
    if (undated && trip.start_date && (days.length || (trip.end_date && trip.end_date !== trip.start_date))) trip.notes.push(`${undated} ${undated === 1 ? "activity has" : "activities have"} no date and will go on the first day.`);
  }
  if (!trips.size) errors.push("No trips found. The file needs a sheet with the columns Trip and Activity. The template shows how.");
  return { trips: [...trips.values()], errors };
}

/** Activities are kept by day, so a trip with undated ones needs to know when it was. */
export const needsDate = (trip: TripPlan) => !trip.start_date && trip.items.length > 0;
const expensesOf = (trip: TripPlan) => trip.items.filter((item) => item.paid);
export const countsOf = (trip: TripPlan) => ({ activities: trip.items.length, expenses: expensesOf(trip).length });

export async function importTrip(trip: TripPlan, startDate: string | null, budgetCategories: ExpenseCategory[]) {
  const first = trip.start_date ?? startDate;
  const codes = [...new Set(trip.destinations.map((place) => place.country_code))];
  const ids = Object.fromEntries(budgetCategories.map(({ slug, id }) => [slug, id]));
  const { error } = await db.rpc("import_trip", {
    plan: {
      id: trip.id, title: trip.title, description: trip.description, currency: trip.currency, start_date: first, end_date: trip.end_date ?? first,
      country_code: codes.length === 1 ? codes[0] : null, destinations: trip.destinations, rates: trip.rates,
      budgets: Object.fromEntries(Object.entries(trip.budgets).map(([slug, amount]) => [ids[slug] ?? "total", amount])),
      items: trip.items.map(({ id, day, fields, details }) => ({ id, day: day ?? first, fields, details })),
      expenses: expensesOf(trip).map((item) => ({ id: crypto.randomUUID(), description: item.fields.title, item_id: item.id, category_id: categoryFor(item.fields as Item, budgetCategories), ...item.paid })),
    },
  });
  // The same trip was already saved, and only the answer got lost on the way.
  if (error && error.code !== "23505") throw error;
}
export async function loadCategories(): Promise<ExpenseCategory[]> {
  const { data, error } = await db.from("expense_categories").select("id,slug,name").is("trip_id", null);
  if (error) throw error;
  return data as ExpenseCategory[];
}

export async function openWorkbook(file: File): Promise<Sheet[]> {
  if (!/\.xlsx$/i.test(file.name)) throw new UserError("Choose an Excel file that ends in .xlsx.");
  if (file.size > 5_000_000) throw new UserError("That file is larger than 5 MB. Remove pictures or other sheets, then try again.");
  const { default: readFile } = await import("read-excel-file/universal-single-thread");
  try { return (await readFile(await file.arrayBuffer())) as Sheet[]; }
  catch (error) { console.warn("Reading the file failed.", error); throw new UserError("That file couldn't be opened. Save it again in Excel as .xlsx, without a password, then try again."); }
}
