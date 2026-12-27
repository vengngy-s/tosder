import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/itinerary";
import { addUp, converter, daysLeft, type Money, readAmount } from "@/lib/money";
import type { Trip } from "@/lib/trips";

describe("reading an amount", () => {
  it.each([["24.50", 24.5], ["1,234.50", 1234.5], ["1.234,50", 1234.5], ["12,5", 12.5], ["1,000", 1000], ["1 000", 1000], ["0", 0], ["", null], ["  ", null]])("%s", (text, amount) => expect(readAmount(text)).toBe(amount));
  it.each(["free", "-5", "1,2,3", "€20", "1e5", "9999999999999"])("refuses %s", (text) => expect(() => readAmount(text)).toThrow("Check the amount"));
});

it("converts with a rate typed either way round", () => {
  const convert = converter("EUR", [{ from_currency: "USD", to_currency: "EUR", rate: 0.84 }, { from_currency: "EUR", to_currency: "PLN", rate: 4.25 }]);
  expect(convert(100, "USD")).toBeCloseTo(84);
  expect(convert(85, "PLN")).toBeCloseTo(20);
  expect(convert(5, "EUR")).toBe(5);
  expect(convert(5, "HUF")).toBeNull();
});

it("counts the days the money must last", () => {
  const trip = { start_date: "2027-05-05", end_date: "2027-05-11" };
  expect([daysLeft(trip, "2027-05-01"), daysLeft(trip, "2027-05-05"), daysLeft(trip, "2027-05-11"), daysLeft(trip, "2027-05-12")]).toEqual([7, 7, 1, null]);
  expect(daysLeft({ start_date: null, end_date: null })).toBeNull();
});

describe("adding up a trip", () => {
  const place = (id: string, country_code: string) => ({ id, country_code }) as Trip["destinations"][number];
  const trip = { currency: "EUR", destinations: [place("krakow", "PL"), place("vienna", "AT")] };
  const item = (id: string, category: Item["category"], cost: number | null, currency: string | null, destination_id: string | null = null) => ({ id, category, estimated_cost: cost, estimated_currency: currency, destination_id }) as Item;
  const more = { created_by: "me", split_method: "none" as const, parts: [] };
  const money: Money = {
    people: [], settlements: [],
    categories: ["food", "transportation", "activities", "other"].map((slug) => ({ id: slug, slug, name: slug })),
    budgets: [{ category_id: null, amount: 600, currency: "EUR" }, { category_id: "food", amount: 150, currency: "EUR" }],
    items: [item("flight", "transportation", 44, "EUR", "krakow"), item("dinner", "restaurant", 20, "EUR"), item("castle", "attraction", 42.5, "PLN", "krakow"), item("walk", "outdoor", 0, "HUF"), item("park", "outdoor", null, null)],
    expenses: [{ id: "1", description: "Flight", amount: 87, currency: "USD", paid_on: null, category_id: "transportation", item_id: "flight", version: 1, created_at: "", ...more }, { id: "2", description: "Snack", amount: 3, currency: "EUR", paid_on: null, category_id: null, item_id: null, version: 1, created_at: "", ...more }],
    rates: [{ from_currency: "USD", to_currency: "EUR", rate: 0.84 }, { from_currency: "EUR", to_currency: "PLN", rate: 4.25 }],
  };
  const name = (code: string | null) => code && { PL: "Poland", AT: "Austria" }[code]!;
  const line = (lines: { key: string; planned: number; paid: number }[], key: string) => { const { planned, paid } = lines.find((entry) => entry.key === key)!; return [planned, paid].map((amount) => Math.round(amount * 100) / 100); };

  it("uses a category's own amount, or else its activities", () => {
    const totals = addUp(trip, money, name);
    expect(totals.limit).toBe(600);
    expect(totals.planned).toBeCloseTo(150 + 44 + 10);
    expect(totals.paid).toBeCloseTo(76.08);
    expect(line(totals.categories, "food")).toEqual([150, 0]);
    expect(line(totals.categories, "transportation")).toEqual([44, 73.08]);
    expect(line(totals.categories, "other")).toEqual([0, 3]);
    expect(totals.missing).toEqual([]);
    expect(totals.foreign).toEqual(["PLN", "USD"]);
  });
  it("groups by country, with everything unlinked last", () => {
    const { countries } = addUp(trip, money, name);
    expect(countries.map(({ name }) => name)).toEqual(["Poland", "Not linked to a country"]);
    expect(line(countries, "Poland")).toEqual([54, 73.08]);
  });
  it("leaves out amounts without a rate, and says which", () => {
    const totals = addUp(trip, { ...money, rates: [] }, name);
    expect(totals.missing).toEqual(["PLN", "USD"]);
    expect(totals.paid).toBe(3);
  });
});
