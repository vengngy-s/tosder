import { describe, expect, it } from "vitest";
import { arrange, chatWait, dayLabel, findLinks, mergeMessages, type Message, shortTime } from "@/lib/chat";

const at = (time: string) => new Date(`2027-01-05T${time}`).toISOString();
const message = (id: string, time: string, more: Partial<Message> = {}): Message => ({ id, sender_id: "ana", body: id, created_at: at(time), changed_at: at(time), deleted_at: null, file: null, ...more });
const ids = (list: Message[]) => list.map(({ id }) => id).join("");

describe("putting messages together", () => {
  const list = [message("a", "10:00:00"), message("b", "10:01:00")];
  it("adds new ones in order, and late ones where they belong", () => expect(ids(mergeMessages(list, [message("d", "10:03:00"), message("c", "10:00:30")]))).toBe("acbd"));
  it("keeps the same list when nothing changed, so the page doesn't redraw", () => expect(mergeMessages(list, [message("a", "10:00:00")])).toBe(list));
  it("replaces a deleted message", () => expect(mergeMessages(list, [message("a", "10:00:00", { body: "", deleted_at: at("10:05:00"), changed_at: at("10:05:00") })])[0].body).toBe(""));
  it("keeps unsent messages last until the saved one replaces them", () => {
    const sending = mergeMessages(list, [message("x", "09:00:00", { state: "sending" })]);
    expect(ids(sending)).toBe("abx");
    const saved = mergeMessages(sending, [message("x", "10:00:45")]);
    expect(ids(saved)).toBe("axb");
    expect(saved[1].state).toBeUndefined();
  });
  it("compares the database's times, whatever the number of decimals", () => {
    const times = ["2027-01-05T10:00:01+00:00", "2027-01-05T10:00:01.1+00:00", "2027-01-05T10:00:01.12+00:00", "2027-01-05T10:00:02+00:00"];
    expect(ids(mergeMessages([], [3, 1, 0, 2].map((n) => message(String(n), "10:00:00", { created_at: times[n] }))))).toBe("0123");
  });
});

it("groups one person's messages, and starts each day", () => {
  const shape = arrange([message("a", "10:00:00"), message("b", "10:01:00"), message("c", "10:02:00", { sender_id: "bo" }), message("d", "10:30:00", { sender_id: "bo" }), message("e", "10:31:00", { created_at: new Date("2027-01-06T10:31:00").toISOString(), sender_id: "bo" })]);
  expect(shape.map(({ newDay, first, last }) => [newDay, first, last].map(Number).join(""))).toEqual(["110", "001", "011", "011", "111"]);
});

it("finds web addresses without the punctuation around them", () => {
  expect(findLinks("See https://maps.app/x?a=1, or (http://a.kh/b).")).toEqual([{ text: "See ", link: false }, { text: "https://maps.app/x?a=1", link: true }, { text: ", or (", link: false }, { text: "http://a.kh/b", link: true }, { text: ").", link: false }]);
  for (const text of ["javascript:alert(1)", "no links", "http://"]) expect(findLinks(text)).toEqual([{ text, link: false }]);
});

it("names days the way people do", () => {
  const now = new Date("2027-01-05T12:00:00");
  expect([dayLabel(at("08:05:00"), now), dayLabel(new Date("2027-01-04T23:59:00").toISOString(), now), dayLabel(new Date("2026-12-27T10:00:00").toISOString(), now)]).toEqual(["Today", "Yesterday", "Sun, 27 Dec 2026"]);
  expect([shortTime(at("08:05:00"), now), shortTime(new Date("2026-12-27T10:00:00").toISOString(), now)]).toEqual(["08:05", "27 Dec"]);
});

it("looks less often, then stops, when nobody is there", () => expect([0, 3, 20, 61].map((minutes) => chatWait(minutes * 60_000))).toEqual([3000, 10000, 30000, null]));
