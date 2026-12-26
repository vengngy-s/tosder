import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countsOf, needsDate, openWorkbook, readPlans, type Sheet } from "@/lib/import";

const open = async (path: string) => readPlans(await openWorkbook(new File([readFileSync(path)], "trips.xlsx")));
const activities = (...rows: Record<string, unknown>[]): Sheet => {
  const columns = [...new Set(["Trip", "Activity", ...rows.flatMap(Object.keys)])];
  return { sheet: "Plan", data: [["My plan"], columns, ...rows.map((row) => columns.map((name) => row[name] ?? null))] };
};
const only = (...rows: Record<string, unknown>[]) => readPlans([activities(...rows.map((row) => ({ Trip: "A", Activity: "Walk", ...row })))]).trips[0];

describe("reading a file", () => {
  it("reads the template that people download", async () => {
    const { trips: [trip, ...others], errors } = await open("public/tosder-template.xlsx");
    expect([others, errors, trip.errors, trip.notes]).toEqual([[], [], [], []]);
    expect(trip).toMatchObject({ start_date: "2027-01-16", end_date: "2027-01-17", currency: "USD", budgets: { total: 150, food: 40 }, destinations: [{ name: "Siem Reap", country_code: "KH" }] });
    expect(trip.items[0]).toMatchObject({ day: "2027-01-16", details: { mode: "bus", from_place: "Phnom Penh", to_place: "Siem Reap" }, paid: { amount: 15, currency: "USD", paid_on: "2027-01-04" }, fields: { start_time: "07:00", end_time: "13:00", category: "transportation", booked: true, estimated_cost: 15 } });
    expect(trip.items[1].fields).toMatchObject({ location: "West entrance", notes: "Getting there: Car or taxi", booked: false });
  });
  it("puts activities and places in travel order, and reads rates", async () => {
    const { trips: [alps, dayOut, broken] } = await open("tests/browser/files/trips.xlsx");
    expect(alps.items.map(({ fields }) => fields.title)).toEqual(["Night train", "Cable car"]);
    expect(alps.destinations.map(({ name }) => name)).toEqual(["Munich", "Innsbruck"]);
    expect(alps.rates).toEqual([{ from_currency: "USD", to_currency: "EUR", rate: 0.8 }]);
    expect(countsOf(alps)).toEqual({ activities: 2, expenses: 1 });
    expect([needsDate(alps), needsDate(dayOut)]).toEqual([false, true]);
    expect(broken.errors).toEqual(['Activities, row 5: "next week" isn\'t a date Tosder can read. Use a date like 2026-05-31.']);
  });
  it("takes the currency from a title, and leaves blanks blank", () => {
    const table = { sheet: "Overview", data: [["Trip", "First day", "Last day", "Budget limit (EUR)", "Food estimate, whole trip (EUR)"], ["A", new Date("2026-05-05"), null, 600, null], [null], ["Total", 1, 1, 1, 1]] };
    const { trips } = readPlans([table, activities({ Trip: "a", Activity: "Walk" })]);
    expect(trips).toHaveLength(1);
    expect(trips[0]).toMatchObject({ currency: "EUR", budgets: { total: 600 }, start_date: "2026-05-05", end_date: null, description: null });
    expect(trips[0].items[0]).toMatchObject({ day: null, paid: null, fields: { estimated_cost: null, estimated_currency: null, booked: null, notes: null, location: null, start_time: null } });
  });
  it.each([["2026-05-05", "2026-05-05"], ["5 May 2026", "2026-05-05"], [new Date("2026-05-05T00:00:00Z"), "2026-05-05"]])("reads the date %s", (value, day) => expect(only({ Date: value }).items[0].day).toBe(day));
  it.each([["7:05", "07:05"], ["18:30:00", "18:30"], [0.5, "12:00"], [new Date("1899-12-31T21:30:00Z"), "21:30"]])("reads the time %s", (value, time) => expect(only({ Start: value }).items[0].fields.start_time).toBe(time));
  it.each([[{ Date: "05/06/2026" }, "isn't a date"], [{ Date: "2026-02-30" }, "isn't a date"], [{ Start: "25:00" }, "isn't a time"], [{ "Estimated cost": "cheap" }, "isn't an amount"], [{ Paid: -4 }, "isn't an amount"], [{ "Estimated cost": 4, Currency: "euros" }, "isn't a currency"], [{ Activity: "" }, "no activity name"], [{ Activity: "x".repeat(161) }, "longer than 160"]])("explains %o", (row, problem) => {
    const { errors } = only(row);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^Plan, row 3: /);
    expect(errors[0]).toContain(problem);
  });
  it("carries on, with a note, when a word isn't known", () => {
    const trip = only({ Country: "Narnia", Category: "Magic", Transport: "Lion" }, { Date: "2026-05-05" });
    expect(trip.errors).toEqual([]);
    expect(trip.notes).toHaveLength(4);
    expect(trip.items[1].fields.category).toBe("other");
  });
  it("says so when there is nothing to import, or a row belongs to no trip", async () => {
    expect(readPlans([{ sheet: "Shopping", data: [["Milk", 2]] }]).errors[0]).toContain("No trips found");
    expect(readPlans([activities({ Activity: "Walk" }, { Trip: "A", Activity: "Walk" })]).errors).toEqual(["Plan, row 3: this row has no trip name, so it will be left out."]);
    await expect(openWorkbook(new File(["x"], "trips.csv"))).rejects.toThrow(".xlsx");
    await expect(openWorkbook(new File(["not a workbook"], "trips.xlsx"))).rejects.toThrow("couldn't be opened");
  });
});
