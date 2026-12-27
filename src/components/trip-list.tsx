"use client";
import { FileSpreadsheet, LayoutGrid, List, Luggage, Plus, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { countryName } from "@/lib/countries";
import { statusLabels, tripStatus, type Status } from "@/lib/dates";
import { listTrips, type Trip } from "@/lib/trips";
import { Invitations, loadInvitations } from "./invitations";
import { Loading, LoadFailed } from "./load-states";
import { EmptyState, PageHeader } from "./page-parts";
import { PhotoCreditsLink } from "./photo-credits-link";
import { RequireUser } from "./session-provider";
import { TripCard, TripRow } from "./trip-card";
import { useLoad } from "./use-load";

const later = "9999";
const sorts = {
  next: { label: "Next to leave", compare: (a: Trip, b: Trip) => rank(a) - rank(b) || (a.start_date ?? later).localeCompare(b.start_date ?? later) },
  newest: { label: "Newest first", compare: (a: Trip, b: Trip) => b.created_at.localeCompare(a.created_at) },
  title: { label: "Name", compare: (a: Trip, b: Trip) => a.title.localeCompare(b.title) },
};
const rank = (trip: Trip) => ({ ongoing: 0, upcoming: 1, planning: 2, completed: 3 })[tripStatus(trip.start_date, trip.end_date)];
const matches = (trip: Trip, search: string) =>
  [trip.title, countryName(trip.country_code), ...trip.destinations.flatMap((item) => [item.name, countryName(item.country_code)])]
    .some((text) => text?.toLowerCase().includes(search));

export const NewTripLink = () => <Link href="/trips/new" className="btn btn-primary gap-2"><Plus size={20} aria-hidden />New trip</Link>;

const Actions = () => (
  <div className="flex flex-wrap gap-3">
    <NewTripLink />
    <Link href="/trips/import" className="btn btn-quiet gap-2 border border-line"><FileSpreadsheet size={20} aria-hidden />Import from Excel</Link>
  </div>
);

export function TripList({ kind }: { kind: "mine" | "group" }) {
  return <RequireUser>{(user) => <Trips kind={kind} userId={user.user_id} email={user.email} />}</RequireUser>;
}

/** Loaded together, so nothing moves down the page after it appears. */
const loadGroups = async () => { const [trips, invitations] = await Promise.all([listTrips(), loadInvitations()]); return { trips, invitations }; };

function Trips({ kind, userId, email }: { kind: "mine" | "group"; userId: string; email: string }) {
  const trips = useLoad(loadGroups, userId);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status | "all">("all");
  const [sort, setSort] = useState<keyof typeof sorts>("next");
  const [view, setView] = useState<"grid" | "list">("grid");

  const mine = kind === "mine";
  const header = mine
    ? <PageHeader title="My Trips" action={<Actions />}>Every trip you create, from a day out to a long journey.</PageHeader>
    : <PageHeader title="Group Trips">Trips you share with friends and family.</PageHeader>;
  if (trips.status === "loading") return <>{header}<Loading /></>;
  if (trips.status === "failed") return <>{header}<LoadFailed what="Your trips" retry={() => void trips.reload()} /></>;

  const invitations = <Invitations list={trips.data.invitations} email={email} reload={trips.reload} />;
  const all = trips.data.trips.filter((trip) => (mine ? trip.owner_id === userId : trip.trip_members.length > 0));
  if (!all.length) {
    return (
      <>
        {header}
        {invitations}
        {mine
          ? <EmptyState icon={Luggage} title="No trips yet">Start with a name. You can add dates and destinations whenever you know them.</EmptyState>
          : <EmptyState icon={UsersRound} title="No group trips yet">To start one, open any of your trips and choose People. Trips you join appear here too.</EmptyState>}
      </>
    );
  }

  const shown = all.filter((trip) => matches(trip, search.trim().toLowerCase()) && (status === "all" || tripStatus(trip.start_date, trip.end_date) === status))
    .sort(sorts[sort].compare);
  const control = "h-11 rounded-lg border border-field bg-card px-3 text-base text-ink";
  return (
    <>
      {header}
      {invitations}
      <div className="mb-6 flex flex-wrap gap-3">
        <input type="search" aria-label="Search trips" placeholder="Search by name or place" value={search} onChange={(event) => setSearch(event.target.value)} className={`${control} min-w-0 flex-1 basis-56`} />
        <select aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value as Status | "all")} className={control}>
          <option value="all">All trips</option>
          {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value as keyof typeof sorts)} className={control}>
          {Object.entries(sorts).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <div role="group" aria-label="View" className="flex h-11 rounded-lg border border-field bg-card">
          {([["grid", "Grid", LayoutGrid], ["list", "List", List]] as const).map(([value, label, Icon]) => (
            <button key={value} type="button" aria-label={label} aria-pressed={view === value} onClick={() => setView(value)}
              className={`grid h-full w-11 place-items-center rounded-[0.4rem] ${view === value ? "bg-forest text-white" : ""}`}><Icon size={20} aria-hidden /></button>
          ))}
        </div>
      </div>
      {!shown.length && <p>No trips match. Try another search or choose All trips.</p>}
      {shown.length > 0 && (view === "grid"
        ? <><ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">{shown.map((trip) => <TripCard key={trip.id} trip={trip} />)}</ul><PhotoCreditsLink /></>
        : <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">{shown.map((trip) => <TripRow key={trip.id} trip={trip} />)}</ul>)}
    </>
  );
}
