import { describe, expect, it } from "vitest";
import { daysBetween, formatDates, stoneText, today, tripStatus } from "@/lib/dates";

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
