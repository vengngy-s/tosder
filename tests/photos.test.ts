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

describe("Cambodia", () => {
  const provinces = ["Banteay Meanchey", "Battambang", "Kampong Cham", "Kampong Chhnang", "Kampong Speu", "Kampong Thom", "Kampot", "Kandal", "Kep", "Koh Kong", "Kratié", "Mondulkiri", "Oddar Meanchey",
    "Pailin", "Phnom Penh", "Preah Sihanouk", "Preah Vihear", "Prey Veng", "Pursat", "Ratanakiri", "Siem Reap", "Stung Treng", "Svay Rieng", "Takéo", "Tboung Khmum"];
  it("has a different photo for each of its 25 provinces", () => {
    const shown = provinces.map((name) => placePhoto(place(`${name} Province`, "KH"))?.place);
    expect(shown).not.toContain(undefined);
    expect(new Set(shown).size).toBe(25);
  });
  it.each([["Kompong Thom", "Kampong Thom"], ["Takeo", "Takeo"], ["Sihanoukville", "Sihanoukville"], ["Mondul Kiri", "Mondulkiri"], ["Banlung", "Ratanakiri"]])("knows %s as %s", (name, expected) => {
    expect(placePhoto(place(name, "KH"))?.place).toBe(expected);
  });
  it.each([["Koh Rong Trip", "Koh Rong"], ["Koh Rong Samloem with friends", "Koh Rong Samloem"], ["Koh Rong Sanloem", "Koh Rong Samloem"], ["Angkor Thom", "Bayon"], ["Bayon at sunrise", "Bayon"], ["Angkor Wat", "Angkor Wat"], ["Siem Reap", "Siem Reap"],
    ["Bokor weekend", "Bokor"], ["Kampot", "Kampot"], ["Kirirom National Park", "Kirirom"], ["Kulen waterfall", "Phnom Kulen"], ["Kompong Phluk", "Tonle Sap"], ["Phú Quốc", "Phu Quoc"], ["Koh Samui", "Koh Samui"]])("knows the trip %s, with or without a country", (title, expected) => {
    expect(trip(title, null)).toBe(expected);
    if (!["Phu Quoc", "Koh Samui"].includes(expected)) expect(trip(title, "KH")).toBe(expected);
  });
  it("shows the province a trip goes to, not Angkor Wat", () => {
    expect(trip("Weekend with friends", "KH", place("Mondulkiri", "KH"))).toBe("Mondulkiri");
    expect(trip("Koh Kong 2027", "KH")).toBe("Koh Kong");
    expect(trip("Cambodia", "KH")).toBe("Siem Reap");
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
