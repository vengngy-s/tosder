import { db } from "./db";
import { UserError } from "./errors";

export type Spot = { lat: number; lng: number; accuracy: number };
export type Place = Spot & { user_id: string; name: string; moved_at: string; until: string };
export const lengths = [[15, "15 minutes"], [60, "1 hour"], [480, "8 hours"]] as const;

export async function tripLocations(trip: string) {
  const { data, error } = await db.rpc("trip_locations", { trip });
  if (error) throw error;
  return data as Place[];
}
/** Starts sharing when `minutes` is given, otherwise moves a place already shared. Null means sharing has ended. */
export async function shareLocation(trip: string, { lat, lng, accuracy }: Spot, minutes?: number) {
  const { data, error } = await db.rpc("share_location", { trip, lat, lng, accuracy, ...(minutes && { minutes }) });
  if (error?.code === "42501") { if (minutes) throw new UserError("You are no longer in this trip."); return null; }
  if (error) throw error;
  return data as string | null;
}
export async function stopSharing(trip?: string) {
  const { error } = await db.rpc("stop_sharing", trip ? { trip } : {});
  if (error) throw error;
}

export const toSpot = ({ coords }: GeolocationPosition): Spot => ({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });
export const refused = "Tosder can't see where you are. Turn on location on your phone, allow it for this site in your browser's settings, then open this page again.";
export function currentSpot() {
  return new Promise<Spot>((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new UserError("This browser can't share a location."));
    navigator.geolocation.getCurrentPosition((position) => resolve(toSpot(position)),
      ({ code }) => reject(new UserError(code === 1 ? refused : "Your location wasn't found. Go near a window or outside, and try again.")), { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 });
  });
}

/** Metres between two places, in a straight line. */
export function distance(a: Pick<Spot, "lat" | "lng">, b: Pick<Spot, "lat" | "lng">) {
  const [from, to, turn] = [a.lat, b.lat, b.lng - a.lng].map((degrees) => (degrees * Math.PI) / 180);
  const part = Math.sin((to - from) / 2) ** 2 + Math.cos(from) * Math.cos(to) * Math.sin(turn / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(part)));
}
export const sayDistance = (metres: number) => (metres < 1000 ? `${Math.max(10, Math.round(metres / 10) * 10)} m` : metres < 100_000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.round(metres / 1000).toLocaleString("en")} km`);
export function sayAgo(moment: string, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(moment)) / 60_000);
  if (minutes < 2) return "Just now";
  return minutes < 60 ? `${minutes} minutes ago` : `${Math.floor(minutes / 60)} hour${minutes < 120 ? "" : "s"} ago`;
}

/** Sends a move of 10 metres or more at most every 10 seconds, and otherwise once a minute to say "still here". */
export function worthSending(last: (Spot & { at: number }) | null, next: Spot, now: number) {
  if (!last) return true;
  const waited = now - last.at;
  return waited >= 60_000 || (waited >= 10_000 && distance(last, next) >= 10);
}
export const mapWait = (idle: number) => (idle < 10 * 60_000 ? 5_000 : idle < 60 * 60_000 ? 20_000 : null);
export const bannerWait = (idle: number) => (idle < 10 * 60_000 ? 10_000 : idle < 60 * 60_000 ? 30_000 : null);
