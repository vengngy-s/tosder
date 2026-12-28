"use client";
import { CalendarDays, Compass, Eye, MapPin, MessageCircle, Pencil, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { loadMoney } from "@/lib/budget";
import { countryName } from "@/lib/countries";
import { daysBetween, formatDates } from "@/lib/dates";
import { deleteTrip, getTripAccess, visibilityLabel } from "@/lib/trips";
import { BudgetSummary } from "./budget-summary";
import { ConfirmButton } from "./confirm-button";
import { CoverChooser } from "./cover-chooser";
import { Destinations } from "./destinations";
import { Loading, LoadFailed } from "./load-states";
import { PlanSummary } from "./plan-summary";
import { RequireUser } from "./session-provider";
import { StatusBadge, TripStone } from "./trip-card";
import { TripCover } from "./trip-cover";
import { TripNotFound } from "./trip-not-found";
import { TripTabs } from "./trip-tabs";
import { useLoad } from "./use-load";

export function TripView() {
  const id = useSearchParams().get("id") ?? "";
  return <RequireUser>{(user) => <Details id={id} userId={user.user_id} />}</RequireUser>;
}

/** Loaded together, so nothing moves down the page after it appears. */
async function load(id: string, userId: string) {
  const access = await getTripAccess(id, userId);
  return access && { ...access, money: await loadMoney(id) };
}

function Details({ id, userId }: { id: string; userId: string }) {
  const router = useRouter();
  const result = useLoad(() => load(id, userId), `${id} ${userId}`);
  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="This trip" retry={() => void result.reload()} />;
  if (!result.data) return <TripNotFound />;
  const { trip, isOwner, canEdit, ownerName, money } = result.data;
  const days = trip.start_date && trip.end_date ? daysBetween(trip.start_date, trip.end_date) + 1 : null;
  const facts = [
    { icon: CalendarDays, label: "Dates", value: `${formatDates(trip.start_date, trip.end_date)}${days ? `, ${days} ${days === 1 ? "day" : "days"}` : ""}` },
    { icon: MapPin, label: "Main country", value: countryName(trip.country_code) ?? "Not chosen yet" },
    { icon: Eye, label: "Visibility", value: trip.visibility === "public" ? `Public, ${trip.show_plan ? "with" : "without"} the plan` : visibilityLabel(trip.visibility) },
    { icon: UserRound, label: "Owner", value: ownerName },
  ];
  return (
    <div className="space-y-6">
      <TripTabs id={trip.id} current="view" />
      <section className="overflow-hidden rounded-2xl border border-line bg-card">
        <div className="relative">
          <TripCover trip={trip} sizes="100vw" credit className="h-52 w-full sm:h-80" />
          <TripStone trip={trip} className="absolute bottom-0 right-5 origin-bottom-right scale-125 border-b-0 sm:right-8" />
          {canEdit && <CoverChooser trip={trip} reload={result.reload} />}
        </div>
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 basis-64">
              <h1 className="break-words text-3xl font-bold tracking-tight sm:text-4xl">{trip.title}</h1>
              <p className="mt-3"><StatusBadge trip={trip} /></p>
            </div>
            <div className="flex flex-wrap gap-2">
              {trip.visibility === "public" && <Link href={`/explore/trip?id=${trip.id}`} className="btn btn-quiet gap-2 border border-line"><Compass size={18} aria-hidden />Public page</Link>}
              {trip.trip_members.length > 0 && <Link href={`/messages/chat?id=${trip.id}`} className="btn btn-quiet gap-2 border border-line"><MessageCircle size={18} aria-hidden />Chat</Link>}
              {canEdit && <Link href={`/trips/edit?id=${trip.id}`} className="btn btn-primary gap-2"><Pencil size={18} aria-hidden />Edit</Link>}
              {isOwner && (
                <ConfirmButton label="Delete trip" className="btn btn-quiet gap-2 border border-line" title={`Delete ${trip.title}?`}
                  text="Its destinations, plans and expenses will be gone for everyone in the trip. You can't undo this." confirm="Delete trip"
                  action={async () => { await deleteTrip(trip); router.push("/trips"); }}><Trash2 size={18} aria-hidden />Delete</ConfirmButton>
              )}
            </div>
          </div>
          {trip.description && <p className="mt-5 max-w-[70ch] whitespace-pre-line break-words text-lg">{trip.description}</p>}
          <dl className="mt-6 grid gap-5 border-t border-line pt-6 sm:grid-cols-2 xl:grid-cols-4">
            {facts.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex gap-3"><Icon size={21} className="mt-0.5 shrink-0 text-link" aria-hidden /><div><dt className="text-sm text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div></div>
            ))}
          </dl>
        </div>
      </section>
      <PlanSummary trip={trip} items={money.items} canEdit={canEdit} />
      <BudgetSummary trip={trip} money={money} userId={userId} canEdit={canEdit} />
      <Destinations trip={trip} canEdit={canEdit} reload={result.reload} />
    </div>
  );
}
