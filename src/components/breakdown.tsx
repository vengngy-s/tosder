"use client";
import { useState } from "react";
import { formatMoney, type Totals } from "@/lib/money";
import { Bar } from "./budget-totals";

/** Planned against paid, by category or by country. */
export function Breakdown({ totals, currency, hasCountries }: { totals: Totals; currency: string; hasCountries: boolean }) {
  const [by, setBy] = useState<"categories" | "countries">("categories");
  const lines = totals[by].filter(({ planned, paid }) => planned || paid);
  if (!lines.length) return null;
  const show = (amount: number) => formatMoney(amount, currency);
  return (
    <section aria-labelledby="breakdown" className="rounded-2xl border border-line bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="breakdown" className="text-2xl font-bold">Planned and paid</h2>
        {hasCountries && (
          <div role="group" aria-label="Group by" className="flex rounded-xl border border-field p-1">
            {([["categories", "Category"], ["countries", "Country"]] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={by === value} onClick={() => setBy(value)} className={`min-h-10 rounded-lg px-4 font-semibold ${by === value ? "bg-forest text-white" : "hover:bg-mist"}`}>{label}</button>
            ))}
          </div>
        )}
      </div>
      {by === "countries" && <p className="mt-2 max-w-[65ch] text-muted">Planned amounts here come from the activities in your daily plan.</p>}
      <ul className="mt-5 grid gap-x-10 gap-y-5 lg:grid-cols-2">
        {lines.map(({ key, name, planned, paid }) => (
          <li key={key}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
              <h3 className="font-sans font-bold">{name}</h3>
              <p className="tabular-nums"><strong>{show(paid)}</strong> <span className="text-muted">{planned ? `of ${show(planned)}` : "not planned"}</span></p>
            </div>
            <Bar part={paid} whole={planned} label={`${name}: ${show(paid)} paid, ${show(planned)} planned`} />
          </li>
        ))}
      </ul>
    </section>
  );
}
