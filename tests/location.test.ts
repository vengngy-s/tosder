import { describe, expect, it } from "vitest";
import { bannerWait, distance, mapWait, sayAgo, sayDistance, worthSending } from "@/lib/location";

const independence = { lat: 11.5564, lng: 104.9282, accuracy: 10 };
const angkor = { lat: 13.4125, lng: 103.867, accuracy: 10 };

it("measures in a straight line", () => {
  expect(distance(independence, angkor) / 1000).toBeCloseTo(236, 0);
  expect(distance(independence, independence)).toBe(0);
  expect(distance({ lat: 0, lng: 179.999 }, { lat: 0, lng: -179.999 })).toBeLessThan(250);
});
it("says distances and times the way people do", () => {
  expect([3, 347, 1249, 236_100, 1_234_567].map(sayDistance)).toEqual(["10 m", "350 m", "1.2 km", "236 km", "1,235 km"]);
  const now = Date.parse("2027-01-01T12:00:00Z");
  expect(["11:59:30", "11:48:00", "10:30:00", "08:00:00"].map((time) => sayAgo(`2027-01-01T${time}Z`, now))).toEqual(["Just now", "12 minutes ago", "1 hour ago", "4 hours ago"]);
});
describe("sending a place", () => {
  const last = { ...independence, at: 0 };
  const moved = { ...independence, lat: independence.lat + 0.001 };
  it("sends the first one, then moves, then only a sign of life", () => {
    expect(worthSending(null, independence, 0)).toBe(true);
    expect([worthSending(last, moved, 5_000), worthSending(last, moved, 10_000)]).toEqual([false, true]);
    expect([worthSending(last, independence, 30_000), worthSending(last, independence, 60_000)]).toEqual([false, true]);
  });
});
it("stops looking when nobody is there", () => expect([mapWait(0), mapWait(4e6), bannerWait(0), bannerWait(4e6)]).toEqual([5000, null, 10000, null]));
