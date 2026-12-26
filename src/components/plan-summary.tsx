"use client";
import Link from "next/link";
import { formatDay, today } from "@/lib/dates";
import { listItems, timeRange } from "@/lib/itinerary";
import type { Trip } from "@/lib/trips";
import { CategoryIcon } from "./category-icon";
import { Loading, LoadFailed } from "./load-states";
import { itemPlace } from "./plan-timeline";
import { useLoad } from "./use-load";

/** The next few activities, shown on the trip's overview. */
export function PlanSummary({ trip, canEdit }: { trip: Trip; canEdit: boolean }) {
  const result = useLoad(() => listItems(trip.id), trip.id);
  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="The daily plan" retry={() => void result.reload()} />;
  const ahead = result.data.filter((item) => item.day >= today());
  const shown = (ahead.length ? ahead : result.data).slice(0, 4);
  return (
    <section aria-labelledby="plan" className="rounded-2xl border border-line bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="plan" className="text-2xl font-bold">{ahead.length ? "Next in the plan" : "Daily plan"}</h2>
        <Link href={`/trips/itinerary?id=${trip.id}`} className="btn btn-quiet border border-line">{shown.length || !canEdit ? "Open daily plan" : "Plan your days"}</Link>
      </div>
      {!shown.length && <p className="mt-3 text-muted">Nothing planned yet.</p>}
      <ul className="mt-4 space-y-4">
        {shown.map((item) => (
          <li key={item.id} className="flex gap-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mist"><CategoryIcon item={item} size={19} /></span>
            <div className="min-w-0"><h3 className="break-words font-bold">{item.title}</h3><p className="break-words text-muted">{[formatDay(item.day, "short"), timeRange(item), itemPlace(item, trip)].filter(Boolean).join(", ")}</p></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
