"use client";
import { Compass } from "lucide-react";
import { useEffect, useState } from "react";
import { countryName } from "@/lib/countries";
import { formatDates } from "@/lib/dates";
import { db, type PublicTrip } from "@/lib/db";
import { EmptyState } from "./page-parts";
import { PhotoCreditsLink } from "./photo-credits-link";
import { TripCover } from "./trip-cover";

export function PublicTrips() {
  const [trips, setTrips] = useState<PublicTrip[] | "failed" | null>(null);
  useEffect(() => {
    let active = true;
    db.from("public_trips").select("id,title,description,country_code,start_date,end_date,traveller")
      .order("published_at", { ascending: false }).limit(24)
      .then(({ data, error }) => { if (active) setTrips(error ? "failed" : (data as PublicTrip[])); },
        () => { if (active) setTrips("failed"); });
    return () => { active = false; };
  }, []);

  if (!trips) return <div role="status" className="h-44 animate-pulse rounded-2xl bg-line"><span className="sr-only">Loading</span></div>;
  if (trips === "failed") return <p role="alert">Trips didn&apos;t load. Check your connection and refresh the page.</p>;
  if (!trips.length) return <EmptyState icon={Compass} title="No published trips yet">Trips that travellers choose to make public will appear here.</EmptyState>;
  return (
    <>
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {trips.map((trip) => (
        <li key={trip.id} className="overflow-hidden rounded-2xl border border-line bg-card">
          <TripCover trip={trip} className="h-44 w-full" />
          <div className="p-5">
            <h2 className="break-words text-xl font-bold">{trip.title}</h2>
            <p className="mt-1 text-muted">{[countryName(trip.country_code), formatDates(trip.start_date, trip.end_date)].filter(Boolean).join(", ")}</p>
            <p className="mt-1 text-sm text-muted">By {trip.traveller}</p>
            {trip.description && <p className="mt-3 line-clamp-4 break-words">{trip.description}</p>}
          </div>
        </li>
      ))}
    </ul>
    <PhotoCreditsLink />
    </>
  );
}
