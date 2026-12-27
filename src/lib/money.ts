import { daysBetween, today, tripStatus } from "./dates";
import { UserError } from "./errors";
import type { Category, Item } from "./itinerary";
import type { Part, Person, Settlement } from "./split";
import type { Trip } from "./trips";

export type Rate = { from_currency: string; to_currency: string; rate: number };
export type Budget = { category_id: string | null; amount: number; currency: string };
export type ExpenseCategory = { id: string; slug: string; name: string };
export type Expense = { id: string; description: string; amount: number; currency: string; paid_on: string | null; category_id: string | null; item_id: string | null; version: number; created_at: string; created_by: string; split_method: "none" | "equal" | "custom"; parts: Part[] };
export type Money = { people: Person[]; settlements: Settlement[]; budgets: Budget[]; categories: ExpenseCategory[]; expenses: Expense[]; rates: Rate[]; items: Item[] };

const common = ["USD", "EUR", "KHR", "THB", "VND", "GBP"];
const names = new Intl.DisplayNames("en", { type: "currency" });
const label = (code: string) => ({ code, name: `${code}, ${names.of(code) ?? code}` });
export const currencies = {
  common: common.map(label),
  others: (Intl.supportedValuesOf?.("currency") ?? []).filter((code) => !common.includes(code)).map(label),
};

export const formatMoney = (amount: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);

/** Reads "1,234.50", "1.234,50" and "12,5". Null when empty. */
export function readAmount(text: string): number | null {
  let value = text.replace(/[\s'’]/g, "");
  if (!value) return null;
  if (/^\d+,\d{1,2}$|^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(value)) value = value.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) value = value.replace(/,/g, "");
  if (!/^\d+(\.\d*)?$/.test(value) || Number(value) >= 1e12) throw new UserError("Check the amount. Use numbers only, like 24.50.");
  return Math.round(Number(value) * 100) / 100;
}

/** Turns any amount into the trip's main currency, or null when the trip has no rate for it. */
export function converter(main: string, rates: Rate[]) {
  return (amount: number, currency: string) => {
    if (currency === main) return amount;
    const direct = rates.find((rate) => rate.from_currency === currency && rate.to_currency === main);
    if (direct) return amount * direct.rate;
    const reverse = rates.find((rate) => rate.from_currency === main && rate.to_currency === currency);
    return reverse ? amount / reverse.rate : null;
  };
}

const slugs: Record<Category, string> = {
  attraction: "activities", outdoor: "activities", restaurant: "food", accommodation: "accommodation",
  transportation: "transportation", shopping: "shopping", entertainment: "entertainment", other: "other",
};
/** The expense category that fits an activity. */
export const categoryFor = (item: Item, categories: ExpenseCategory[]) => categories.find(({ slug }) => slug === slugs[item.category])?.id ?? null;

/** Days the money still has to last: the whole trip before it starts, none once it's over. */
export function daysLeft({ start_date: start, end_date }: Pick<Trip, "start_date" | "end_date">, now = today()) {
  const end = end_date ?? start;
  const status = tripStatus(start, end_date, now);
  return start && end && (status === "upcoming" || status === "ongoing") ? daysBetween(status === "upcoming" ? start : now, end) + 1 : null;
}

export type Line = { key: string; name: string; planned: number; paid: number; estimates: number };

/** Adds everything up in the trip's main currency. A category's planned amount replaces its activities' estimates. */
export function addUp(trip: Pick<Trip, "currency" | "destinations">, { budgets, categories, expenses, rates, items, settlements }: Money, countryName: (code: string | null) => string | null) {
  const convert = converter(trip.currency, rates);
  const missing = new Set<string>();
  const value = (amount: number, currency: string) => {
    const result = convert(amount, currency);
    if (result === null && amount) missing.add(currency);
    return result ?? 0;
  };
  const country = (itemId: string | null) => {
    const place = items.find(({ id }) => id === itemId)?.destination_id;
    return countryName(trip.destinations.find(({ id }) => id === place)?.country_code ?? null);
  };
  const byCategory = new Map<string, Line>(categories.map(({ id, name }) => [id, { key: id, name, planned: 0, paid: 0, estimates: 0 }]));
  const byCountry = new Map<string, Line>();
  const other = categories.find(({ slug }) => slug === "other")?.id ?? "";
  const add = (map: Map<string, Line>, key: string, name: string, part: "planned" | "paid" | "estimates", amount: number) => {
    const line = map.get(key) ?? { key, name, planned: 0, paid: 0, estimates: 0 };
    line[part] += amount;
    map.set(key, line);
  };
  const unlinked = "Not linked to a country";
  for (const item of items) {
    if (!item.estimated_cost) continue;
    const amount = value(item.estimated_cost, item.estimated_currency!);
    const place = country(item.id) ?? unlinked;
    add(byCategory, categoryFor(item, categories) ?? other, "Other", "estimates", amount);
    add(byCountry, place, place, "planned", amount);
  }
  for (const line of byCategory.values()) line.planned = line.estimates;
  for (const { category_id, amount, currency } of budgets) if (category_id) byCategory.get(category_id)!.planned = value(amount, currency);
  for (const { category_id, item_id, amount, currency } of expenses) {
    const place = country(item_id) ?? unlinked;
    add(byCategory, category_id ?? other, "Other", "paid", value(amount, currency));
    add(byCountry, place, place, "paid", value(amount, currency));
  }
  for (const { amount, currency } of settlements) value(amount, currency);
  const total = budgets.find(({ category_id }) => !category_id);
  const lines = [...byCategory.values()];
  const sum = (part: "planned" | "paid") => lines.reduce((result, line) => result + line[part], 0);
  return {
    limit: total ? value(total.amount, total.currency) : null, planned: sum("planned"), paid: sum("paid"), missing: [...missing].sort(),
    categories: lines, countries: [...byCountry.values()].sort((a, b) => Number(a.key === unlinked) - Number(b.key === unlinked) || a.name.localeCompare(b.name)),
    foreign: [...new Set([...budgets, ...expenses, ...settlements].map(({ currency }) => currency).concat(items.flatMap((item) => (item.estimated_cost ? item.estimated_currency! : []))))].filter((code) => code !== trip.currency).sort(),
  };
}
export type Totals = ReturnType<typeof addUp>;
