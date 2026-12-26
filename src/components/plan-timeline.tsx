"use client";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { formatDay, today } from "@/lib/dates";
import { categories, deleteItem, type Item, modes, moveItem, type PlanDay, timeRange } from "@/lib/itinerary";
import { formatMoney } from "@/lib/money";
import type { Trip } from "@/lib/trips";
import { CategoryIcon } from "./category-icon";
import { ConfirmButton } from "./confirm-button";
import { ItemForm } from "./item-form";

const iconButton = "grid size-11 place-items-center rounded-lg hover:bg-mist disabled:opacity-30 disabled:hover:bg-transparent";
const link = "font-semibold text-link underline";
type Props = { trip: Trip; days: PlanDay[]; canEdit: boolean; reload: () => Promise<void> };

/** The one-line summary under an activity's name. */
export function itemPlace(item: Item, trip: Trip) {
  const { mode, from_place, to_place, service_number } = item.details;
  if (item.category === "transportation") return [mode && mode !== "other" ? modes[mode] : categories.transportation, service_number, [from_place, to_place].filter(Boolean).join(" → ")].filter(Boolean).join(", ");
  const destination = trip.destinations.find(({ id }) => id === item.destination_id)?.name;
  return [categories[item.category], item.location, destination].filter(Boolean).join(", ");
}

function ItemText({ item, trip }: { item: Item; trip: Trip }) {
  const { booking_reference, website_url, phone } = item.details;
  return (
    <div className="min-w-0 flex-1 basis-48">
      {timeRange(item) && <p className="font-semibold tabular-nums text-link">{timeRange(item)}</p>}
      <h3 className="break-words text-lg font-bold leading-snug">{item.title}</h3>
      <p className="break-words text-muted">{itemPlace(item, trip)}</p>
      {(item.estimated_cost !== null || item.booked !== null) && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          {item.estimated_cost !== null && <span className="font-semibold tabular-nums">{item.estimated_cost ? formatMoney(item.estimated_cost, item.estimated_currency!) : "Free"}</span>}
          {item.booked !== null && <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${item.booked ? "bg-mist" : "bg-cap text-night"}`}>{item.booked ? "Booked" : "To book"}</span>}
        </p>
      )}
      {item.description && <p className="mt-2 max-w-[65ch] whitespace-pre-line break-words">{item.description}</p>}
      {item.notes && <p className="mt-2 max-w-[65ch] whitespace-pre-line break-words border-l-4 border-cap pl-3">{item.notes}</p>}
      {(booking_reference || website_url || phone) && (
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 break-all">
          {booking_reference && <span>Booking <strong>{booking_reference}</strong></span>}
          {website_url && <a href={website_url} target="_blank" rel="noopener noreferrer" className={link}>{new URL(website_url).hostname.replace(/^www\./, "")}</a>}
          {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={link}>{phone}</a>}
        </p>
      )}
    </div>
  );
}

export function PlanTimeline({ trip, days, canEdit, reload }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [problem, setProblem] = useState("");
  const now = today();

  async function move(items: Item[], index: number, by: -1 | 1) {
    setMoving(true);
    setProblem("");
    try { await moveItem(items, index, by); await reload(); }
    catch { setProblem("The order didn't save. Check your connection and try again."); }
    setMoving(false);
  }

  return (
    <div className="space-y-5">
      {problem && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">{problem}</p>}
      {days.map(({ date, number, items }) => (
        <section key={date} id={`day-${date}`} aria-labelledby={`title-${date}`} className="scroll-mt-4 rounded-2xl border border-line bg-card p-5 sm:p-7">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h2 id={`title-${date}`} className="flex items-center gap-4">
              <span className="grid h-14 w-12 shrink-0 place-items-center rounded-t-full border-2 border-night bg-cap pt-2 font-display text-xl font-bold text-night"><span className="sr-only">Day </span>{number ?? "–"}</span>
              <span className="text-xl font-bold sm:text-2xl">{formatDay(date)}
                {date === now && <span className="ml-3 rounded-full bg-cap px-2.5 py-0.5 align-middle font-sans text-sm font-semibold text-night">Today</span>}
                {number === null && <span className="block font-sans text-base font-normal text-muted">Outside your trip dates</span>}
              </span>
            </h2>
            {canEdit && open !== date && <button type="button" aria-label={`Add activity on ${formatDay(date)}`} onClick={() => setOpen(date)} className="btn btn-quiet gap-2 border border-line"><Plus size={18} aria-hidden />Add activity</button>}
          </header>
          {!items.length && open !== date && <p className="mt-3 text-muted">Nothing planned.</p>}
          {items.length > 0 && (
            <ol className="mt-6">
              {items.map((item, index) => (
                <li key={item.id} className="relative pb-7 pl-16 last:pb-0">
                  {index < items.length - 1 && <span aria-hidden className="absolute bottom-0 left-[1.4rem] top-11 border-l-4 border-dotted border-cap" />}
                  <span className="absolute left-0 top-0 grid size-12 place-items-center rounded-full bg-mist"><CategoryIcon item={item} size={22} /></span>
                  {open === item.id ? <ItemForm trip={trip} days={days} day={date} item={item} close={() => setOpen(null)} saved={reload} /> : (
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <ItemText item={item} trip={trip} />
                      {canEdit && (
                        <div className="-ml-2.5 flex">
                          <button type="button" aria-label={`Move ${item.title} earlier`} disabled={moving || index === 0} onClick={() => void move(items, index, -1)} className={iconButton}><ArrowUp size={19} aria-hidden /></button>
                          <button type="button" aria-label={`Move ${item.title} later`} disabled={moving || index === items.length - 1} onClick={() => void move(items, index, 1)} className={iconButton}><ArrowDown size={19} aria-hidden /></button>
                          <button type="button" aria-label={`Edit ${item.title}`} onClick={() => setOpen(item.id)} className={iconButton}><Pencil size={18} aria-hidden /></button>
                          <ConfirmButton label={`Remove ${item.title}`} className={iconButton} title={`Remove ${item.title}?`} text="It will disappear from the plan for everyone." confirm="Remove"
                            action={async () => { await deleteItem(item); await reload(); }}><Trash2 size={18} aria-hidden /></ConfirmButton>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          {open === date && <div className="mt-6"><ItemForm trip={trip} days={days} day={date} close={() => setOpen(null)} saved={reload} /></div>}
        </section>
      ))}
    </div>
  );
}
