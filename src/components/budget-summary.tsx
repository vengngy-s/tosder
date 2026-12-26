"use client";
import Link from "next/link";
import { loadMoney } from "@/lib/budget";
import { countryName } from "@/lib/countries";
import { addUp } from "@/lib/money";
import type { Trip } from "@/lib/trips";
import { BudgetTotals } from "./budget-totals";
import { Loading, LoadFailed } from "./load-states";
import { useLoad } from "./use-load";

/** The trip's money at a glance, shown on its overview. */
export function BudgetSummary({ trip, canEdit }: { trip: Trip; canEdit: boolean }) {
  const result = useLoad(() => loadMoney(trip.id), trip.id);
  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="The budget" retry={() => void result.reload()} />;
  const totals = addUp(trip, result.data, countryName);
  const empty = totals.limit === null && !totals.planned && !totals.paid && !totals.missing.length;
  return (
    <section aria-labelledby="budget" className="rounded-2xl border border-line bg-card p-5 sm:p-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="budget" className="text-2xl font-bold">Budget</h2>
        <Link href={`/trips/budget?id=${trip.id}`} className="btn btn-quiet border border-line">{empty && canEdit ? "Set a budget" : "Open budget"}</Link>
      </div>
      {empty ? <p className="text-muted">No budget or expenses yet.</p> : <BudgetTotals trip={trip} totals={totals} />}
      {totals.missing.length > 0 && <p className="mt-4 text-muted">Some amounts need an exchange rate and aren&apos;t counted yet.</p>}
    </section>
  );
}
