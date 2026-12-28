import type { CoverPhoto } from "./covers";
import { countryName } from "./countries";
import { type PhotoRow, photoRows } from "./photo-list";

/** `file` is the last part of its address at Wikimedia, with the folder. */
export type Photo = { country: string; place: string; names: string[]; by: string; licence: string; file: string; width: number; page: string; sizes: { src: string; width: number }[] };
type Place = { name: string; country_code: string | null };
type Pictured = { title: string; country_code: string | null; destinations?: Place[] };

/** Wikimedia only serves certain widths. */
const widths = [250, 500, 960, 1280];
function toPhoto([country, places, file, by, licence, width = 1280]: PhotoRow): Photo {
  const name = encodeURIComponent(file.slice(3));
  const names = places.split(", ");
  return {
    country, place: names[0], names: names.map(plain), by, licence, file, width, page: `https://commons.wikimedia.org/wiki/File:${name}`,
    sizes: widths.filter((size) => size <= width).map((size) => ({ width: size, src: `https://upload.wikimedia.org/wikipedia/commons/thumb/${file[0]}/${file.slice(0, 2)}/${name}/${size}px-${name}` })),
  };
}
/** "Hội An" and "Hoi An" are the same place. */
function plain(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
export const photos = photoRows.map(toPhoto);

/** A photo someone chose from Wikimedia Commons. */
export const chosenPhoto = ({ file, place, by, licence, width }: CoverPhoto): Photo => ({ ...toPhoto(["", "", file, by, licence, width]), place });

/** Tosder's own photos of the places a text mentions. */
export const photosOf = (text: string) => photos.filter((photo) => mention(photo, text) >= 0);

/** Where a photo's place is mentioned in a text, as whole words. -1 if it isn't. */
function mention(photo: Photo, text: string) {
  const found = photo.names.map((name) => ` ${plain(text)} `.indexOf(` ${name} `)).filter((at) => at >= 0);
  return found.length ? Math.min(...found) : -1;
}
/** A photo of this very place, or of its country when the place is a country. */
export function placePhoto({ name, country_code }: Place): Photo | null {
  const own = photos.find((photo) => (!country_code || photo.country === country_code) && mention(photo, name) >= 0);
  if (own) return own;
  return photos.find(({ country }) => plain(countryName(country) ?? "") === plain(name)) ?? null;
}

/** The photo for a trip: a place in its name, then the best known place it visits, then its country. */
export function tripPhoto({ title, country_code, destinations = [] }: Pictured): Photo | null {
  const codes = [...new Set([country_code, ...destinations.map((place) => place.country_code)].filter((code) => code !== null))];
  const named = photos.filter((photo) => (!codes.length || codes.includes(photo.country)) && mention(photo, title) >= 0)
    .sort((a, b) => mention(a, title) - mention(b, title))[0];
  if (named) return named;
  const ofCountry = (code: string) => {
    const choices = photos.filter(({ country }) => country === code);
    return choices.find((photo) => destinations.some((place) => place.country_code === code && mention(photo, place.name) >= 0)) ?? choices[0] ?? null;
  };
  const words = ` ${plain(title)} `;
  const titled = [...new Set(photos.map(({ country }) => country))].find((code) => words.includes(` ${plain(countryName(code) ?? code)} `));
  if (titled) return ofCountry(titled);
  if (codes.length === 1) return ofCountry(codes[0]);
  return destinations.map(placePhoto).find(Boolean) ?? codes.map(ofCountry).find(Boolean) ?? null;
}
