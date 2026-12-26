import { daysLeft, formatMoney, type Totals } from "@/lib/money";
import type { Trip } from "@/lib/trips";

export function Bar({ part, whole, label }: { part: number; whole: number; label: string }) {
  const over = part > whole + 0.005;
  return (
    <div role="img" aria-label={label} className="h-2.5 overflow-hidden rounded-full bg-line">
      <div className={`h-full rounded-full ${over ? "bg-[#c8372d]" : "bg-forest dark:bg-link"}`} style={{ width: `${Math.min(100, whole ? (part / whole) * 100 : part ? 100 : 0)}%` }} />
    </div>
  );
}

/** What is left, and the figures behind it. */
export function BudgetTotals({ trip, totals }: { trip: Trip; totals: Totals }) {
  const { limit, planned, paid } = totals;
  const show = (amount: number) => formatMoney(amount, trip.currency);
  const left = limit === null ? null : limit - paid;
  const days = daysLeft(trip);
  const used = limit ? Math.round((paid / limit) * 100) : null;
  const spare = limit === null ? null : limit - planned;
  const facts = [
    { label: "Budget", value: limit === null ? "Not set" : show(limit) },
    { label: "Planned", value: show(planned), note: planned && spare !== null ? (spare >= 0 ? `${show(spare)} spare` : `${show(-spare)} too much`) : null },
    { label: "Paid", value: show(paid), note: used === null ? null : `${used}% of budget` },
    ...(left !== null && left > 0 && days ? [{ label: "Left per day", value: show(left / days), note: `for ${days} ${days === 1 ? "day" : "days"}` }] : []),
  ];
  return (
    <>
      {left !== null && (
        <>
          <p className="font-display text-4xl font-bold tabular-nums tracking-tight sm:text-5xl">{show(Math.abs(left))} <span className="text-2xl">{left < -0.005 ? "over budget" : "left"}</span></p>
          <div className="mt-4"><Bar part={paid} whole={limit!} label={`${used ?? 0}% of the budget is spent`} /></div>
        </>
      )}
      <dl className={`grid grid-cols-2 gap-5 ${left === null ? "" : "mt-6"} ${facts.length > 3 ? "lg:grid-cols-4" : "sm:grid-cols-3"}`}>
        {facts.map(({ label, value, note }) => <div key={label}><dt className="text-muted">{label}</dt><dd className="text-xl font-bold tabular-nums">{value}{note && <span className="block text-base font-normal text-muted">{note}</span>}</dd></div>)}
      </dl>
    </>
  );
}
