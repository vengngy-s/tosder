import { describe as group, expect, it } from "vitest";
import { describe, type Notification, withNewest } from "@/lib/notifications";

const note = (type: Notification["type"], data: object = {}, more: object = {}) => ({ id: "n", trip_id: "t", title: "Laos", actor: "Dara", unread: true, created_at: "2027-01-01T10:00:00+00:00", open: true, type, data, ...more }) as Notification;
const said = (...values: Parameters<typeof note>) => { const { words, detail } = describe(note(...values)); return [words.join(""), detail].filter(Boolean).join(" | "); };

group("what a notification says", () => {
  it("names people and trips", () => {
    expect(said("joined")).toBe("Dara joined Laos.");
    expect(describe(note("joined")).words.filter((_, index) => index % 2)).toEqual(["Dara", "Laos"]);
    expect(said("left", {}, { actor: null })).toBe("Someone left Laos.");
    expect(said("role", { role: "viewer" })).toBe("Dara changed what you can do in Laos. | You can view it, but not edit it.");
    expect(said("renamed", { before: "Laos", after: "Lao trip" })).toBe("Dara renamed Laos to Lao trip.");
    expect(said("dates", { start: "2027-02-01", end: "2027-02-04" })).toBe("Dara changed the dates of Laos. | 1 – 4 Feb 2027");
    expect(said("dates", { start: null, end: null })).toBe("Dara removed the dates of Laos.");
  });
  it("counts plan changes", () => {
    expect(said("plan", { name: "Lake", items: ["a"], change: "added" })).toBe("Dara added Lake to the plan of Laos.");
    expect(said("plan", { name: "Lake", items: ["a", "b"], change: "changed" })).toBe("Dara made 2 changes to the plan of Laos. | Last one: Lake");
  });
  it("says your share of an expense", () => {
    const hotel = { name: "Hotel", change: "added", amount: 60, currency: "USD", share: 20, paid: false };
    expect(said("expense", hotel)).toBe("Dara added Hotel in Laos. | $60.00. Your share is $20.00.");
    expect(said("expense", { ...hotel, share: 0, paid: true })).toBe("Dara added Hotel in Laos. | $60.00, paid by you. You have no share.");
    expect(said("expense", { ...hotel, change: "deleted" })).toBe("Dara deleted Hotel in Laos. | It was $60.00.");
  });
  it("says who paid whom back", () => {
    const back = { change: "added", amount: 10, currency: "USD", you_paid: true, other: "Sok" };
    expect(said("payment", back)).toBe("Dara recorded that you paid Sok $10.00 back in Laos.");
    expect(said("payment", { ...back, other: "Dara" })).toBe("Dara recorded that you paid them $10.00 back in Laos.");
    expect(said("payment", { ...back, you_paid: false })).toBe("Dara recorded that Sok paid you $10.00 back in Laos.");
    expect(said("payment", { ...back, you_paid: false, other: "Dara", change: "deleted" })).toBe("Dara deleted the record that they paid you $10.00 back in Laos.");
  });
  it("opens the right page, and nothing for a trip that is closed to this person", () => {
    expect(describe(note("expense", { currency: "USD", amount: 1 })).href).toBe("/trips/budget?id=t");
    expect(describe(note("removed")).href).toBeNull();
    expect(describe(note("plan", { name: "Lake", items: [], change: "added" }, { open: false })).href).toBeNull();
  });
});

it("refreshes the newest page and keeps earlier ones", () => {
  const at = (id: string, hour: number) => note("joined", {}, { id, created_at: `2027-01-01T${String(hour).padStart(2, "0")}:00:00+00:00` });
  const ids = (list: Notification[]) => list.map(({ id }) => id).join("");
  const old = [at("d", 9), at("c", 8), at("b", 7), at("a", 6)];
  expect(ids(withNewest(old, { list: [at("e", 10), at("d", 9)], more: true }))).toBe("edcba");
  expect(ids(withNewest(old, { list: [at("b", 11), at("d", 9)], more: true }))).toBe("bdca");
  expect(ids(withNewest(old, { list: [at("d", 9)], more: false }))).toBe("d");
});
