"use client";
import { CalendarDays, List, Route } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { listItems, planDays } from "@/lib/itinerary";
import { getTripAccess } from "@/lib/trips";
import { Loading, LoadFailed } from "./load-states";
import { EmptyState, PageHeader } from "./page-parts";
import { PlanCalendar } from "./plan-calendar";
import { PlanList } from "./plan-list";
import { PlanTimeline } from "./plan-timeline";
import { RequireUser } from "./session-provider";
import { TripNotFound } from "./trip-not-found";
import { TripTabs } from "./trip-tabs";
import { useLoad } from "./use-load";

export function TripPlan() {
  const id = useSearchParams().get("id") ?? "";
  return <RequireUser>{(user) => <Plan id={id} userId={user.user_id} />}</RequireUser>;
}

async function load(id: string, userId: string) {
  const access = await getTripAccess(id, userId);
  return access && { ...access, items: await listItems(id) };
}

const views = [["timeline", "Timeline", Route], ["calendar", "Calendar", CalendarDays], ["list", "List", List]] as const;

function Plan({ id, userId }: { id: string; userId: string }) {
  const result = useLoad(() => load(id, userId), `${id} ${userId}`);
  const [view, setView] = useState<(typeof views)[number][0]>("timeline");
  const target = useRef<string | null>(null);
  useEffect(() => {
    if (view === "timeline" && target.current) document.getElementById(`day-${target.current}`)?.scrollIntoView();
    target.current = null;
  }, [view]);

  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="The plan" retry={() => void result.reload()} />;
  if (!result.data) return <TripNotFound />;
  const { trip, canEdit, items } = result.data;
  const days = planDays(trip, items);
  return (
    <div className="space-y-6">
      <TripTabs id={trip.id} current="itinerary" />
      <PageHeader title="Daily plan">{trip.title}</PageHeader>
      {!days.length ? (
        <EmptyState icon={CalendarDays} title="Add your trip dates first" action={canEdit && <Link href={`/trips/edit?id=${trip.id}`} className="btn btn-primary">Add dates</Link>}>
          The plan has a section for each day, so Tosder needs to know when you leave and return.
        </EmptyState>
      ) : (
        <>
          <div role="group" aria-label="View" className="flex w-fit rounded-xl border border-field bg-card p-1">
            {views.map(([value, label, Icon]) => (
              <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}
                className={`flex min-h-10 items-center gap-2 rounded-lg px-3 font-semibold sm:px-4 ${view === value ? "bg-forest text-white" : "hover:bg-mist"}`}><Icon size={18} aria-hidden />{label}</button>
            ))}
          </div>
          {view === "timeline" && <PlanTimeline trip={trip} days={days} canEdit={canEdit} reload={result.reload} />}
          {view === "calendar" && <PlanCalendar days={days} choose={(date) => { target.current = date; setView("timeline"); }} />}
          {view === "list" && <PlanList items={items} trip={trip} />}
        </>
      )}
    </div>
  );
}
