"use client";
import { Luggage } from "lucide-react";
import Link from "next/link";
import { type Status, tripStatus } from "@/lib/dates";
import { listNotifications, type Notification } from "@/lib/notifications";
import { listTrips, type Trip } from "@/lib/trips";
import { Invitations, loadInvitations } from "./invitations";
import { Loading, LoadFailed } from "./load-states";
import { NotificationRow } from "./notification-row";
import { EmptyState, PageHeader } from "./page-parts";
import { RequireUser } from "./session-provider";
import { PhotoCreditsLink } from "./photo-credits-link";
import { TripCard } from "./trip-card";
import { NewTripLink } from "./trip-list";
import { useLoad } from "./use-load";

export function Dashboard() {
  return (
    <RequireUser>
      {(user) => (
        <>
          <PageHeader title={`Hello, ${user.display_name.split(" ")[0]}`} action={<NewTripLink />}>Where are you off to next?</PageHeader>
          <Overview userId={user.user_id} email={user.email} />
        </>
      )}
    </RequireUser>
  );
}

// Trips still show when the news can't load.
const loadNews = () => listNotifications(undefined, 3).then(({ list }) => list, (error): Notification[] => { console.warn("Recent updates didn't load.", error); return []; });
const loadAll = async () => { const [trips, invitations, news] = await Promise.all([listTrips(), loadInvitations(), loadNews()]); return { trips, invitations, news }; };

function Overview({ userId, email }: { userId: string; email: string }) {
  const result = useLoad(loadAll, userId);
  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="Your trips" retry={() => void result.reload()} />;
  const { trips, news } = result.data;
  const invitations = <Invitations list={result.data.invitations} email={email} reload={result.reload} />;
  if (!trips.length) {
    return <>{invitations}<EmptyState icon={Luggage} title="Your road starts at kilometre 0" action={<NewTripLink />}>Create your first trip and it will appear here, with a count of the days until you leave.</EmptyState></>;
  }

  const withStatus = (status: Status) => trips.filter((trip) => tripStatus(trip.start_date, trip.end_date) === status);
  const soonest = (a: Trip, b: Trip) => a.start_date!.localeCompare(b.start_date!);
  const groups = [
    { title: "Happening now", trips: withStatus("ongoing").sort(soonest) },
    { title: "Coming up", trips: withStatus("upcoming").sort(soonest).slice(0, 3) },
    { title: "Still planning", trips: withStatus("planning").sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 3) },
    { title: "Recently completed", trips: withStatus("completed").sort((a, b) => (b.end_date ?? b.start_date!).localeCompare(a.end_date ?? a.start_date!)).slice(0, 3) },
  ].filter((group) => group.trips.length);
  const visited = new Set(withStatus("completed").concat(withStatus("ongoing")).flatMap((trip) => [trip.country_code, ...trip.destinations.map((item) => item.country_code)]).filter(Boolean));
  const totals = [
    [trips.length, trips.length === 1 ? "trip" : "trips"],
    [withStatus("upcoming").length, "coming up"],
    [visited.size, visited.size === 1 ? "country visited" : "countries visited"],
  ];
  return (
    <div className="space-y-10">
      {invitations}
      <ul className="flex flex-wrap gap-x-10 gap-y-3 border-y border-line py-4">
        {totals.map(([number, label]) => <li key={label}><strong className="font-display text-2xl">{number}</strong> <span className="text-muted">{label}</span></li>)}
      </ul>
      {news.length > 0 && (
        <section>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4"><h2 className="text-2xl font-bold">Recent updates</h2><Link href="/notifications" className="font-semibold text-link underline">See all</Link></div>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">{news.map((note) => <NotificationRow key={note.id} note={note} isNew={note.unread} short />)}</ul>
        </section>
      )}
      {groups.map((group) => (
        <section key={group.title}>
          <h2 className="mb-4 text-2xl font-bold">{group.title}</h2>
          <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">{group.trips.map((trip) => <TripCard key={trip.id} trip={trip} />)}</ul>
        </section>
      ))}
      {groups.length > 0 && <PhotoCreditsLink />}
    </div>
  );
}
