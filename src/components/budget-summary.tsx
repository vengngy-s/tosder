import Link from "next/link";
import { countryName } from "@/lib/countries";
import { addUp, formatMoney, type Money } from "@/lib/money";
import { whoOwesWhom } from "@/lib/split";
import type { Trip } from "@/lib/trips";
import { BudgetTotals } from "./budget-totals";

/** The trip's money at a glance, shown on its overview. */
export function BudgetSummary({ trip, money, userId, canEdit }: { trip: Trip; money: Money; userId: string; canEdit: boolean }) {
  const totals = addUp(trip, money, countryName);
  const empty = totals.limit === null && !totals.planned && !totals.paid && !totals.missing.length;
  const mine = money.people.length > 1 && money.expenses.length ? whoOwesWhom(trip.currency, money).lines.find(({ user_id }) => user_id === userId)?.balance : undefined;
  return (
    <section aria-labelledby="budget" className="rounded-2xl border border-line bg-card p-5 sm:p-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="budget" className="text-2xl font-bold">Budget</h2>
        <Link href={`/trips/budget?id=${trip.id}`} className="btn btn-quiet border border-line">{empty && canEdit ? "Set a budget" : "Open budget"}</Link>
      </div>
      {empty ? <p className="text-muted">No budget or expenses yet.</p> : <BudgetTotals trip={trip} totals={totals} />}
      {mine !== undefined && <p className="mt-5 border-t border-line pt-4 text-lg">{mine ? <>{mine > 0 ? "You get back" : "You owe"} <strong className="tabular-nums">{formatMoney(Math.abs(mine), trip.currency)}</strong></> : "You owe nothing, and nobody owes you."}</p>}
      {totals.missing.length > 0 && <p className="mt-4 text-muted">Some amounts need an exchange rate and aren&apos;t counted yet.</p>}
    </section>
  );
}
