"use client";
import { CircleCheck, Download, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { asset } from "@/lib/asset";
import { countryName } from "@/lib/countries";
import { formatDates } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { countsOf, importTrip, loadCategories, needsDate, openWorkbook, readPlans, type TripPlan } from "@/lib/import";
import { timeRange } from "@/lib/itinerary";
import { formatMoney } from "@/lib/money";
import { listTrips, type Trip } from "@/lib/trips";
import { Field } from "./form";
import { PageHeader } from "./page-parts";
import { RequireUser } from "./session-provider";

type Found = { file: string; trips: TripPlan[]; errors: string[]; existing: Trip[]; categories: Awaited<ReturnType<typeof loadCategories>> };
const count = (number: number, one: string, many: string) => `${number} ${number === 1 ? one : many}`;
const message = (error: unknown, otherwise: string) => (error instanceof UserError ? error.message : otherwise);

export function TripImport() {
  return <RequireUser>{() => <Import />}</RequireUser>;
}

function Import() {
  const [found, setFound] = useState<Found | null>(null);
  const [problem, setProblem] = useState("");
  const [reading, setReading] = useState(false);

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    setReading(true);
    setProblem("");
    setFound(null);
    try {
      const [sheets, existing, categories] = await Promise.all([openWorkbook(file), listTrips(), loadCategories()]);
      setFound({ file: file.name, ...readPlans(sheets), existing, categories });
    } catch (error) { setProblem(message(error, "Tosder couldn't check your trips. Check your connection and try again.")); }
    setReading(false);
    // Lets the same file be chosen again after it has been corrected.
    input.value = "";
  }

  return (
    <>
      <PageHeader title="Import from Excel">You&apos;ll see what is in the file before anything is saved.</PageHeader>
      <div className="space-y-6">
        <section aria-label="File" className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-5 sm:p-7">
          <label className={`btn cursor-pointer gap-2 focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-link ${found ? "btn-quiet border border-line" : "btn-primary"}`}>
            <FileSpreadsheet size={20} aria-hidden />{reading ? "Reading…" : found ? "Choose another file" : "Choose an Excel file"}
            <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={reading} onChange={(event) => void choose(event.target)} className="sr-only" />
          </label>
          {found ? <p className="min-w-0 break-words text-muted">{found.file}</p> : <a href={asset("/tosder-template.xlsx")} download className="btn btn-quiet gap-2 border border-line"><Download size={20} aria-hidden />Download the template</a>}
          {problem && <p role="alert" className="w-full rounded-lg bg-danger-soft px-3 py-2 text-danger">{problem}</p>}
        </section>
        {found && <Preview key={found.trips[0]?.id} {...found} />}
      </div>
    </>
  );
}

type Progress = { state: "saving" | "done" } | { state: "failed"; error: string };

function Preview({ trips, errors, existing, categories }: Found) {
  const copyOf = (trip: TripPlan) => existing.some(({ title, start_date }) => title.toLowerCase() === trip.title.toLowerCase() && (start_date === trip.start_date || !trip.start_date));
  const [chosen, setChosen] = useState(() => new Set(trips.filter((trip) => !trip.errors.length && !copyOf(trip)).map(({ id }) => id)));
  const [dates, setDates] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [problem, setProblem] = useState("");
  const waiting = trips.filter(({ id }) => chosen.has(id) && progress[id]?.state !== "done");
  const busy = Object.values(progress).some(({ state }) => state === "saving");
  const done = Object.values(progress).filter(({ state }) => state === "done").length;

  async function save() {
    const undated = waiting.filter((trip) => needsDate(trip) && !dates[trip.id]).map(({ title }) => title);
    if (undated.length) return setProblem(`Add a date for ${new Intl.ListFormat("en").format(undated)}, or untick ${undated.length === 1 ? "it" : "them"}.`);
    setProblem("");
    for (const trip of waiting) {
      const note = (value: Progress) => setProgress((current) => ({ ...current, [trip.id]: value }));
      note({ state: "saving" });
      try { await importTrip(trip, dates[trip.id] || null, categories); note({ state: "done" }); }
      catch (error) { console.warn("Importing failed.", error); note({ state: "failed", error: message(error, "This trip wasn't saved. Check your connection, then press Import again.") }); }
    }
  }

  return (
    <>
      {errors.length > 0 && <ul role="alert" className="space-y-1 rounded-2xl bg-danger-soft p-5 text-danger">{errors.map((error) => <li key={error}>{error}</li>)}</ul>}
      <ul className="space-y-4">
        {trips.map((trip) => {
          const { id, title, currency, budgets, items, destinations } = trip;
          const status = progress[id];
          const { activities, expenses } = countsOf(trip);
          const places = [...new Set(destinations.map((place) => countryName(place.country_code) ?? place.name))];
          const facts = [count(activities, "activity", "activities"), budgets.total !== undefined && `${formatMoney(budgets.total, currency)} budget`, expenses > 0 && count(expenses, "expense", "expenses")];
          return (
            <li key={id} className="rounded-2xl border border-line bg-card p-5 sm:p-6">
              <div className="flex gap-4">
                {status?.state === "done" ? <CircleCheck size={24} className="mt-0.5 shrink-0 text-link" aria-hidden /> : (
                  <input type="checkbox" id={`pick-${id}`} checked={chosen.has(id)} disabled={busy || trip.errors.length > 0} className="mt-1 size-6 shrink-0 accent-forest disabled:opacity-40"
                    onChange={() => setChosen((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; })} />
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-xl font-bold"><label htmlFor={`pick-${id}`}>{title}</label></h2>
                  <p className="break-words text-muted">{[formatDates(trip.start_date ?? (status?.state === "done" ? dates[id] : null), trip.end_date), places.join(", ")].filter(Boolean).join(" · ")}</p>
                  <p className="font-semibold">{facts.filter(Boolean).join(", ")}</p>
                  {status?.state === "saving" && <p role="status" className="mt-2">Saving…</p>}
                  {status?.state === "failed" && <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-danger">{status.error}</p>}
                  {status?.state === "done" ? <Link href={`/trips/view?id=${id}`} className="btn btn-quiet mt-3 border border-line">Open trip</Link> : (
                    <>
                      {copyOf(trip) && <p className="mt-3 rounded-lg bg-cap px-3 py-2 font-semibold text-night">You already have a trip with this name{trip.start_date ? " and date" : ""}. Importing it adds a second one.</p>}
                      {needsDate(trip) && !trip.errors.length && (
                        <div className="mt-4 max-w-72"><Field label="When was this trip?" name={`date-${id}`} type="date" disabled={busy} value={dates[id] ?? ""} onChange={(event) => setDates((current) => ({ ...current, [id]: event.target.value }))} hint="The file has no date. A rough one is fine." /></div>
                      )}
                      {trip.errors.length > 0 && (
                        <div className="mt-3 rounded-lg bg-danger-soft px-4 py-3 text-danger">
                          <p className="font-semibold">Fix this in the file, then choose it again:</p>
                          <Notes lines={trip.errors} />
                        </div>
                      )}
                      {trip.notes.length > 0 && <div className="mt-3 text-muted"><Notes lines={trip.notes} /></div>}
                      {items.length > 0 && (
                        <details className="mt-3">
                          <summary className="w-fit cursor-pointer font-semibold text-link">See {count(activities, "activity", "activities")}</summary>
                          <ul className="mt-3 divide-y divide-line border-y border-line">
                            {items.map(({ id: key, day, fields }) => (
                              <li key={key} className="grid gap-x-4 py-2 sm:grid-cols-[14rem_1fr_auto]">
                                <span className="tabular-nums text-muted">{[day && formatDates(day, null), timeRange(fields)].filter(Boolean).join(", ") || "No date or time"}</span>
                                <span className="min-w-0 break-words">{fields.title}</span>
                                <span className="font-semibold tabular-nums">{fields.estimated_cost ? formatMoney(fields.estimated_cost, fields.estimated_currency ?? currency) : ""}</span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {problem && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">{problem}</p>}
      {done > 0 && !busy && <p role="status" className="rounded-2xl bg-mist px-5 py-4 text-lg font-semibold">{count(done, "trip is", "trips are")} in Tosder now. {done === 1 ? "It is" : "They are"} private until you change that.</p>}
      <div className="flex flex-wrap gap-3">
        {waiting.length > 0 && <button type="button" disabled={busy} onClick={() => void save()} className="btn btn-primary disabled:opacity-60">{busy ? "Importing…" : `Import ${count(waiting.length, "trip", "trips")}`}</button>}
        {done > 0 && !busy && <Link href="/trips" className="btn btn-quiet border border-line">Go to My Trips</Link>}
      </div>
    </>
  );
}

function Notes({ lines }: { lines: string[] }) {
  return <>
    <ul className="mt-1 space-y-1">{lines.slice(0, 8).map((line) => <li key={line} className="break-words">{line}</li>)}</ul>
    {lines.length > 8 && <p className="mt-1">And {lines.length - 8} more.</p>}
  </>;
}
