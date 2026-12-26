import { describe, expect, it } from "vitest";
import { daysBetween, formatDates, stoneText, today, tripStatus, weekday } from "@/lib/dates";
import { type Item, planDays, readWebsite, timeRange } from "@/lib/itinerary";

describe("trip dates", () => {
  const now = "2027-01-10";
  it.each([
    [null, null, "planning", ["?", "days"]],
    ["2027-01-11", "2027-01-12", "upcoming", ["1", "day to go"]],
    ["2027-05-14", null, "upcoming", ["124", "days to go"]],
    ["2027-01-10", "2027-01-12", "ongoing", ["1", "of 3 days"]],
    ["2027-01-08", "2027-01-10", "ongoing", ["3", "of 3 days"]],
    ["2027-01-09", null, "completed", ["1", "day done"]],
    ["2026-12-28", "2027-01-02", "completed", ["6", "days done"]],
  ] as const)("%s to %s is %s", (start, end, status, stone) => {
    expect(tripStatus(start, end, now)).toBe(status);
    expect(stoneText(start, end, now)).toEqual(stone);
  });
  it("writes ranges without repeating the month or year", () => {
    expect(formatDates("2027-05-14", "2027-05-18")).toBe("14 – 18 May 2027");
    expect(formatDates("2027-04-28", "2027-05-02")).toBe("28 Apr – 2 May 2027");
    expect(formatDates("2026-12-30", "2027-01-02")).toBe("30 Dec 2026 – 2 Jan 2027");
    expect(formatDates("2027-05-14", null)).toBe("14 May 2027");
  });
  it("uses the local calendar day, and counts across a clock change", () => {
    expect(today(new Date(2027, 0, 5, 0, 30))).toBe("2027-01-05");
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
  });
});

describe("daily plan", () => {
  const item = (day: string) => ({ day }) as Item;
  it("lists every day of the trip, and keeps activities outside its dates", () => {
    const days = planDays({ start_date: "2027-02-27", end_date: "2027-03-01" }, [item("2027-02-28"), item("2027-03-05")]);
    expect(days.map(({ date, number, items }) => [date, number, items.length])).toEqual([
      ["2027-02-27", 1, 0], ["2027-02-28", 2, 1], ["2027-03-01", 3, 0], ["2027-03-05", null, 1],
    ]);
    expect(planDays({ start_date: null, end_date: null }, [])).toEqual([]);
  });
  it("shows times, including past midnight", () => {
    expect(timeRange({ start_time: "22:00", end_time: "06:30" })).toBe("22:00 – 06:30 next day");
    expect(timeRange({ start_time: "09:00", end_time: null })).toBe("09:00");
    expect(timeRange({ start_time: null, end_time: null })).toBeNull();
  });
  it("accepts only web addresses as links", () => {
    expect(readWebsite("example.com/menu")).toBe("https://example.com/menu");
    expect(readWebsite(" ")).toBeNull();
    for (const bad of ["javascript:alert(1)", "hello", "data:text/html,x"]) expect(() => readWebsite(bad), bad).toThrow();
  });
  it("starts the week on Monday", () => expect([weekday("2027-01-04"), weekday("2027-01-10")]).toEqual([0, 6]));
});
