"use client";
import { MapPin } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { bannerWait, type Place, tripLocations } from "@/lib/location";
import { usePolling } from "./use-polling";

/** Above a chat: who is sharing where they are, with a way to the map. */
export function SharingNow({ tripId, userId }: { tripId: string; userId: string }) {
  const [places, setPlaces] = useState<Place[]>([]);
  const look = useCallback(async () => { try { setPlaces(await tripLocations(tripId)); } catch (error) { console.warn("Looking for locations failed.", error); } }, [tripId]);
  usePolling(look, bannerWait);
  if (!places.length) return null;
  const [one] = places;
  return (
    <Link href={`/messages/map?id=${tripId}`} className="flex min-h-11 items-center justify-center gap-2 bg-mist px-4 py-2 text-center font-semibold hover:bg-line">
      <MapPin size={18} className="shrink-0 text-link" aria-hidden />
      <span className="min-w-0 break-words">{places.length > 1 ? `${places.length} people are sharing their location` : one.user_id === userId ? "You are sharing your location" : `${one.name} is sharing their location`}</span>
      <span className="shrink-0 text-link underline">Map</span>
    </Link>
  );
}
