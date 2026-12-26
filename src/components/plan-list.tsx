"use client";
import { useState } from "react";
import { formatDay } from "@/lib/dates";
import { categories, type Category, type Item, timeRange } from "@/lib/itinerary";
import type { Trip } from "@/lib/trips";
import { CategoryIcon } from "./category-icon";
import { itemPlace } from "./plan-timeline";

/** Everything in one compact list, for finding a booking or checking one kind of activity. */
export function PlanList({ items, trip }: { items: Item[]; trip: Trip }) {
  const [category, setCategory] = useState<Category | "all">("all");
  const used = (Object.keys(categories) as Category[]).filter((key) => items.some((item) => item.category === key));
  const shown = items.filter((item) => category === "all" || item.category === category);
  if (!items.length) return <p className="rounded-2xl border border-line bg-card p-6">Nothing planned yet. Add your first activity in the timeline.</p>;
  return (
    <>
      <select aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value as Category | "all")} className="mb-4 h-11 rounded-lg border border-field bg-card px-3 text-base text-ink">
        <option value="all">All categories</option>
        {used.map((key) => <option key={key} value={key}>{categories[key]}</option>)}
      </select>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
        {shown.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3 sm:px-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mist"><CategoryIcon item={item} size={19} /></span>
            <div className="min-w-0 flex-1 basis-52"><h3 className="break-words font-bold">{item.title}</h3><p className="break-words text-muted">{itemPlace(item, trip)}</p></div>
            <p className="w-full pl-15 tabular-nums sm:w-52 sm:pl-0">{formatDay(item.day, "short")}<span className="block text-muted">{timeRange(item) ?? "Any time"}</span></p>
          </li>
        ))}
      </ul>
    </>
  );
}
