import { describe, expect, it } from "vitest";
import { countryName } from "@/lib/countries";
import { photos, placePhoto, tripPhoto } from "@/lib/photos";

const place = (name: string, country_code: string | null = null) => ({ name, country_code });
const trip = (title: string, country_code: string | null, ...destinations: ReturnType<typeof place>[]) => tripPhoto({ title, country_code, destinations })?.place ?? null;

describe("choosing a photo for a trip", () => {
  it.each([
    ["the country's best known place", "Laos", "LA", [], "Luang Prabang"],
    ["the country, when it is also the destination", "Laos", "LA", [place("Laos", "LA")], "Luang Prabang"],
    ["a place it really visits", "Laos", "LA", [place("Vientiane", "LA")], "Vientiane"],
    ["the best known place it visits", "Switzerland", "CH", [place("Bern", "CH"), place("Lauterbrunnen", "CH")], "Lauterbrunnen"],
    ["the first place in its name", "Barcelona to Zagreb", null, [place("Rome", "IT"), place("Zagreb", "HR"), place("Barcelona", "ES")], "Barcelona"],
    ["a place in its name before the first stop", "Amsterdam and Cologne", null, [place("Brussels", "BE"), place("Amsterdam", "NL")], "Amsterdam"],
    ["its first known stop, across countries", "Central Europe", null, [place("Unknown village", "PL"), place("Krakow", "PL"), place("Vienna", "AT")], "Krakow"],
    ["its country, when no stop is known", "Family visit", null, [place("Grandma's house", "KH")], "Siem Reap"],
    ["a place in its name, with nothing else filled in", "Weekend in Hội An!", null, [], "Hoi An"],
    ["nothing, for a place Tosder doesn't know", "Our garden", null, [], null],
    ["nothing, for a country without a photo", "Adventure", "MN", [place("Ulaanbaatar", "MN")], null],
  ] as const)("uses %s", (_, title, country, destinations, expected) => expect(trip(title, country, ...destinations)).toBe(expected));
  it("doesn't mix up places that share a name, or parts of words", () => {
    expect(trip("Honeymoon", "US", place("Paris", "US"))).toBe("New York");
    expect(placePhoto(place("Balikpapan", "ID"))).toBeNull();
    expect(placePhoto(place("Old Town, Prague", "CZ"))?.place).toBe("Prague");
  });
});

describe("the photo list", () => {
  it("credits every photo and names a real country", () => {
    for (const photo of photos) {
      expect(photo.by && photo.licence, photo.place).toBeTruthy();
      expect(countryName(photo.country), photo.place).not.toBe(photo.country);
      expect(photo.sizes.length).toBeGreaterThan(1);
    }
    expect(new Set(photos.map(({ page }) => page)).size).toBe(photos.length);
  });
  it("builds the address Wikimedia uses", () => {
    expect(photos[0].sizes.at(-1)!.src).toBe("https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Temple_Wat_Xieng_Thong_-_Luang_Prabang_-_Laos.jpg/1280px-Temple_Wat_Xieng_Thong_-_Luang_Prabang_-_Laos.jpg");
  });
});
