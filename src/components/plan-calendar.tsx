"use client";
import { addDays, daysBetween, formatDay, monthName, today, weekday } from "@/lib/dates";
import type { PlanDay } from "@/lib/itinerary";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Whole weeks covering the trip. Choosing a day opens it in the timeline. */
export function PlanCalendar({ days, choose }: { days: PlanDay[]; choose: (date: string) => void }) {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const first = addDays(days[0].date, -weekday(days[0].date));
  const last = days[days.length - 1].date;
  const cells = Array.from({ length: (Math.floor(daysBetween(first, last) / 7) + 1) * 7 }, (_, index) => addDays(first, index));
  const now = today();
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card">
      <div className="grid grid-cols-7 border-b border-line text-center text-sm font-semibold text-muted" aria-hidden>{weekdays.map((name) => <span key={name} className="py-2">{name}</span>)}</div>
      <ol className="grid grid-cols-7">
        {cells.map((date, index) => {
          const day = byDate.get(date);
          const dayOfMonth = Number(date.slice(8));
          const label = <span className={date === now ? "rounded-full bg-cap px-1.5 text-night" : ""}>{dayOfMonth}{(index === 0 || dayOfMonth === 1) && <span className="ml-1">{monthName(date)}</span>}</span>;
          const box = "min-h-20 border-line p-1.5 text-left align-top text-sm sm:min-h-32 sm:p-2 [&:not(:nth-child(7n))]:border-r [&:nth-child(n+8)]:border-t";
          if (!day) return <li key={date} className={`${box} text-muted opacity-60`}>{label}</li>;
          return (
            <li key={date} className={`${box} relative ${day.number ? "bg-mist/60" : ""} hover:bg-mist`}>
              <button type="button" onClick={() => choose(date)} aria-label={`${formatDay(date)}, ${day.items.length} ${day.items.length === 1 ? "activity" : "activities"}`} className="font-bold after:absolute after:inset-0">{label}</button>
              {day.items.length > 0 && <p className="mt-2 text-center sm:hidden"><span className="inline-grid size-7 place-items-center rounded-full bg-forest font-bold text-white">{day.items.length}</span></p>}
              <ul className="mt-1.5 hidden space-y-1 sm:block">
                {day.items.slice(0, 3).map((item) => <li key={item.id} className="truncate rounded bg-card px-1.5 py-0.5">{item.start_time && <strong className="tabular-nums">{item.start_time} </strong>}{item.title}</li>)}
                {day.items.length > 3 && <li className="px-1.5 font-semibold">{day.items.length - 3} more</li>}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
