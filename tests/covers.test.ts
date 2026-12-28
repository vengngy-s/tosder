import { beforeAll, describe, expect, it, vi } from "vitest";
import { readResults, searchWords } from "../src/lib/covers";
import { chosenPhoto, photosOf } from "../src/lib/photos";

it.each([["Koh Rong Trip", "Koh Rong"], ["Weekend in Hội An with friends 2027", "Hội An"], ["Barcelona to Zagreb", "Barcelona Zagreb"], ["New York", "New York"], ["Family trip", "Family"], ["Our trip", "Our"], ["trip", "trip"], ["កោះរ៉ុង", "កោះរ៉ុង"]])("searches for the place in %s", (title, words) => expect(searchWords(title)).toBe(words));

describe("photos found at Wikimedia", () => {
  // Enough of the browser's reader for these tests. The browser tests use the real one.
  beforeAll(() => vi.stubGlobal("DOMParser", class { parseFromString(html: string) { return { body: { textContent: html.replace(/<[^>]*>/g, "") } }; } }));
  const page = (change: object = {}, meta: object = {}, index = 1) => ({ title: "File:Lazy Beach, Koh Rong - panoramio.jpg", index, imageinfo: [{ url: "https://upload.wikimedia.org/wikipedia/commons/a/a1/Lazy_Beach%2C_Koh_Rong_-_panoramio.jpg?utm_source=commons.wikimedia.org&utm_content=original", width: 3000, height: 2000,
    extmetadata: { Artist: { value: '<a href="//x">Dara</a>' }, LicenseShortName: { value: "CC BY-SA 3.0" }, ...meta }, ...change }] });
  it("keeps what a cover needs, in the order Wikimedia gives", () => {
    const [photo, second] = readResults([page({ width: 2400 }, {}, 2), page()]);
    expect(photo).toEqual({ file: "a1/Lazy_Beach,_Koh_Rong_-_panoramio.jpg", place: "Lazy Beach, Koh Rong", by: "Dara", licence: "CC BY-SA 3.0", width: 3000 });
    expect(second.width).toBe(2400);
    expect(chosenPhoto(photo)).toMatchObject({ page: "https://commons.wikimedia.org/wiki/File:Lazy_Beach%2C_Koh_Rong_-_panoramio.jpg", place: "Lazy Beach, Koh Rong" });
    expect(chosenPhoto(photo).sizes.at(-1)!.src).toBe("https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Lazy_Beach%2C_Koh_Rong_-_panoramio.jpg/1280px-Lazy_Beach%2C_Koh_Rong_-_panoramio.jpg");
  });
  it.each([["tall", { height: 4000 }], ["small", { width: 800, height: 500 }], ["a panorama", { width: 9000 }], ["not a photo", { url: "https://upload.wikimedia.org/wikipedia/commons/a/a1/Map.svg" }], ["from elsewhere", { url: "https://evil.test/a/a1/x.jpg" }]])("leaves out one that is %s", (_, change) => expect(readResults([page(change)])).toEqual([]));
  it.each([["another licence", { LicenseShortName: { value: "GFDL" } }], ["no maker", { Artist: { value: " " } }], ["nothing known", { Artist: undefined, LicenseShortName: undefined }]])("leaves out one with %s", (_, meta) => expect(readResults([page({}, meta)])).toEqual([]));
});

it("offers Tosder's own photos of a place first", () => expect(photosOf("Koh Rong").map(({ place }) => place)).toEqual(["Koh Rong"]));
