import { describe, expect, it } from "vitest";
import { byDay, type PublicItem } from "../src/lib/explore";

const item = (id: string, day: number) => ({ id, day }) as PublicItem;
describe("a public plan by day", () => {
  it("keeps the order inside a day, sorts the days and leaves empty ones out", () => {
    expect(byDay([item("a", 3), item("b", 1), item("c", 3)]).map(([day, list]) => [day, list.map(({ id }) => id)])).toEqual([[1, ["b"]], [3, ["a", "c"]]]);
    expect(byDay([])).toEqual([]);
  });
});
