import Link from "next/link";
import { countryName } from "@/lib/countries";
import { formatDates } from "@/lib/dates";
import type { PublicTrip } from "@/lib/explore";
import { TripCover } from "./trip-cover";

/** `by` is left out on the traveller's own page. */
export function PublicTripCard({ trip, by = true }: { trip: PublicTrip; by?: boolean }) {
  const places = trip.destinations.map(({ name }) => name).join(" → ");
  return (
    <li className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-card focus-within:border-link hover:border-link">
      <TripCover trip={trip} className="h-44 w-full" />
      <div className="flex flex-1 flex-col p-5">
        <h2 className="break-words text-xl font-bold"><Link href={`/explore/trip?id=${trip.id}`} className="after:absolute after:inset-0">{trip.title}</Link></h2>
        <p className="mt-1 text-muted">{[countryName(trip.country_code), formatDates(trip.start_date, trip.end_date)].filter(Boolean).join(", ")}</p>
        {places ? <p className="mt-2 line-clamp-2 break-words">{places}</p> : trip.description && <p className="mt-2 line-clamp-3 break-words">{trip.description}</p>}
        <p className="mt-auto flex flex-wrap items-baseline gap-x-3 pt-4 text-sm text-muted">
          {by && <span className="min-w-0 break-words">By <Link href={`/explore/traveller?id=${trip.traveller_id}`} className="relative z-10 font-semibold text-ink underline">{trip.traveller}</Link></span>}
          {trip.show_plan && <span>Daily plan</span>}
          {trip.copies > 0 && <span>Copied {trip.copies === 1 ? "once" : `${trip.copies} times`}</span>}
        </p>
      </div>
    </li>
  );
}
