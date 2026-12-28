import { UserError } from "./errors";
import { clearUnused, type Draft, uploadFile } from "./files";
import { type Trip, updateTrip } from "./trips";

/** A photo on Wikimedia Commons. Whoever made it must always be named. */
export type CoverPhoto = { file: string; place: string; by: string; licence: string; width: number };

const tripWords = new Set("trip trips travel tour getaway vacation holiday holidays honeymoon weekend week weeks day days".split(" "));
/** Left out only when written small: "Hoi An" and "New York" need theirs. */
const smallWords = new Set("a an and at by family for friends from in my new of on our the to visit with year".split(" "));
/** What to search for: the trip's name without words like "trip" or a year, or everything if nothing is left. */
export function searchWords(title: string) {
  const words = title.split(/[^\p{L}\p{M}\p{N}'’-]+/u).filter((word) => word && !tripWords.has(word.toLowerCase()) && !smallWords.has(word) && !/^\d+$/.test(word));
  return words.join(" ") || title.trim();
}

type Page = { title: string; index: number; imageinfo?: { url: string; width: number; height: number; extmetadata?: Record<string, { value: unknown }> }[] };
const licences = /^(CC0|Public domain|CC BY(-SA)? [0-9.]+( [A-Za-z]{2,4})?)$/;
const textOf = (html: unknown) => (new DOMParser().parseFromString(String(html ?? ""), "text/html").body.textContent ?? "").replace(/\s+/g, " ").trim();

/** Keeps the photos that suit a wide cover, may be used freely, and say who made them. */
export function readResults(pages: Page[]): CoverPhoto[] {
  return [...pages].sort((a, b) => a.index - b.index).flatMap(({ title, imageinfo }) => {
    const info = imageinfo?.[0];
    const path = info && /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[0-9a-f]\/([0-9a-f]{2}\/[^/?#]+)(?:\?.*)?$/.exec(info.url)?.[1];
    if (!info || !path || !/\.jpe?g$/i.test(path)) return [];
    const [file, by, licence] = [decodeURIComponent(path), textOf(info.extmetadata?.Artist?.value).slice(0, 200), String(info.extmetadata?.LicenseShortName?.value ?? "")];
    const shape = info.width / info.height;
    // Wikimedia names the small versions of files with very long names differently.
    if (!by || !licences.test(licence) || info.width < 960 || shape < 1.2 || shape > 2.8 || file.length > 150 || /[/?#<>|]/.test(file.slice(3))) return [];
    const place = title.replace(/^File:/, "").replace(/\.\w+$/, "").replace(/ \(\d{6,}\)$| - panoramio$/, "").replace(/_/g, " ").trim().slice(0, 200);
    return [{ file, place, by, licence, width: Math.min(info.width, 100_000) }];
  });
}

export async function searchPhotos(words: string): Promise<CoverPhoto[]> {
  const query = { action: "query", format: "json", formatversion: "2", origin: "*", generator: "search", gsrnamespace: "6", gsrlimit: "50", gsrsearch: `${words} filetype:bitmap filew:>959`,
    prop: "imageinfo", iiprop: "url|size|extmetadata", iiextmetadatafilter: "Artist|LicenseShortName" };
  const response = await fetch(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams(query)}`);
  if (!response.ok) throw new Error(`Wikimedia: ${response.status}`);
  const data = await response.json() as { query?: { pages?: Page[] }; error?: { info: string } };
  if (data.error) throw new Error(`Wikimedia: ${data.error.info}`);
  return readResults(data.query?.pages ?? []).slice(0, 24);
}

/** Saves a chosen photo, an uploaded picture, or nothing, which brings back Tosder's own choice. */
export async function saveCover(trip: Trip, cover: { photo: CoverPhoto } | { picture: Draft } | null) {
  let file: string | null = null;
  if (cover && "picture" in cover) {
    file = crypto.randomUUID();
    await uploadFile(trip.id, file, cover.picture);
  }
  await updateTrip(trip, { cover_photo: cover && "photo" in cover ? cover.photo : null, cover_file: file });
  if (trip.cover_file) void clearUnused().catch(() => { /* The next clearing takes it. */ });
}
export const problemWith = (error: unknown) => (error instanceof UserError ? error.message : "The cover wasn't saved. Check your connection and try again.");
