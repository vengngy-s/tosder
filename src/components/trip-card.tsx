import { MapPin, UsersRound } from "lucide-react";
import Link from "next/link";
import { countryName } from "@/lib/countries";
import { formatDates, statusLabels, stoneText, tripStatus, type Status } from "@/lib/dates";
import { type Trip, visibilityLabel } from "@/lib/trips";
import { TripCover } from "./trip-cover";

const statusStyles: Record<Status, string> = {
  planning: "border border-line", upcoming: "bg-mist", ongoing: "bg-cap text-night", completed: "bg-line",
};

export function StatusBadge({ trip }: { trip: Trip }) {
  const status = tripStatus(trip.start_date, trip.end_date);
  return <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${statusStyles[status]}`}>{statusLabels[status]}</span>;
}

/** A kilometre stone that counts the days to, through and after a trip. */
export function TripStone({ trip, className = "" }: { trip: Trip; className?: string }) {
  const [number, caption] = stoneText(trip.start_date, trip.end_date);
  return (
    <div className={`w-[4.75rem] overflow-hidden rounded-t-full border-2 border-night bg-white text-center text-night ${className}`}>
      <div className="h-7 border-b-2 border-night bg-cap" />
      <p className="px-1 pb-1.5 pt-1 font-display leading-none"><span className="block text-2xl font-bold">{number}</span><span className="text-[0.7rem] font-semibold">{caption}</span></p>
    </div>
  );
}

/** Shown only for trips shared with others. */
function PeopleCount({ trip }: { trip: Trip }) {
  if (!trip.trip_members.length) return null;
  return <span className="ml-auto flex items-center gap-1.5 text-sm text-muted"><UsersRound size={17} aria-hidden />{trip.trip_members.length + 1} people</span>;
}

const places = (trip: Trip) => trip.destinations.map((item) => item.name).join(" → ") || countryName(trip.country_code) || "No destinations yet";

export function TripCard({ trip }: { trip: Trip }) {
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-card focus-within:border-link hover:border-link">
      <div className="relative">
        <TripCover trip={trip} className="h-44 w-full" />
        <TripStone trip={trip} className="absolute bottom-0 right-4 border-b-0" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h2 className="break-words text-xl font-bold"><Link href={`/trips/view?id=${trip.id}`} className="after:absolute after:inset-0">{trip.title}</Link></h2>
        <p className="mt-1">{formatDates(trip.start_date, trip.end_date)}</p>
        <p className="mt-1 line-clamp-2 flex gap-1.5 text-muted"><MapPin size={17} className="mt-1 shrink-0" aria-hidden />{places(trip)}</p>
        <p className="mt-auto flex items-center gap-2 pt-4"><StatusBadge trip={trip} /><span className="text-sm text-muted">{visibilityLabel(trip.visibility)}</span><PeopleCount trip={trip} /></p>
      </div>
    </li>
  );
}

export function TripRow({ trip }: { trip: Trip }) {
  return (
    <li className="relative flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 hover:bg-mist">
      <div className="min-w-0 flex-1 basis-56">
        <h2 className="break-words text-lg font-bold"><Link href={`/trips/view?id=${trip.id}`} className="after:absolute after:inset-0">{trip.title}</Link></h2>
        <p className="truncate text-muted">{places(trip)}</p>
      </div>
      <p className="basis-52">{formatDates(trip.start_date, trip.end_date)}</p>
      <StatusBadge trip={trip} />
    </li>
  );
}
