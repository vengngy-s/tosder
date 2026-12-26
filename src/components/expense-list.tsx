"use client";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteExpense } from "@/lib/budget";
import { formatDates, formatDay } from "@/lib/dates";
import { categoryFor, converter, formatMoney, type Money } from "@/lib/money";
import type { Trip } from "@/lib/trips";
import { ConfirmButton } from "./confirm-button";
import { ExpenseForm } from "./expense-form";

const iconButton = "grid size-11 place-items-center rounded-lg hover:bg-mist";
const card = "rounded-2xl border border-line bg-card p-5 sm:p-7";
type Props = { trip: Trip; money: Money; canEdit: boolean; reload: () => Promise<void> };

export function ExpenseList({ trip, money, canEdit, reload }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const convert = converter(trip.currency, money.rates);
  const paidItems = new Set(money.expenses.map(({ item_id }) => item_id));
  const unpaid = money.items.filter((item) => item.estimated_cost && !paidItems.has(item.id));
  const form = { trip, money, close: () => setOpen(null), saved: reload };
  return (
    <>
      <section aria-labelledby="expenses" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="expenses" className="text-2xl font-bold">Expenses</h2>
          {canEdit && open !== "new" && <button type="button" onClick={() => setOpen("new")} className="btn btn-primary gap-2"><Plus size={18} aria-hidden />Add expense</button>}
        </div>
        {open === "new" && <div className="mt-5"><ExpenseForm {...form} /></div>}
        {!money.expenses.length && open !== "new" && <p className="mt-3 text-muted">Nothing recorded yet.</p>}
        <ul className="mt-3 divide-y divide-line">
          {money.expenses.map((expense) => {
            const { id, description, amount, currency, paid_on, category_id, item_id } = expense;
            const main = currency === trip.currency ? null : convert(amount, currency);
            const activity = money.items.find((item) => item.id === item_id)?.title;
            const facts = [paid_on && formatDates(paid_on, null), money.categories.find((category) => category.id === category_id)?.name, activity !== description && activity];
            return (
              <li key={id} className="py-3">
                {open === id ? <ExpenseForm {...form} expense={expense} /> : (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div className="min-w-0 flex-1 basis-40"><h3 className="break-words font-bold">{description}</h3><p className="break-words text-muted">{facts.filter(Boolean).join(", ") || "No details"}</p></div>
                    <p className="text-right font-bold tabular-nums">{formatMoney(main ?? amount, main === null ? currency : trip.currency)}{main !== null && <span className="block text-sm font-normal text-muted">{formatMoney(amount, currency)}</span>}</p>
                    {canEdit && (
                      <div className="-ml-2.5 flex sm:-mr-2.5 sm:ml-0">
                        <button type="button" aria-label={`Edit ${description}`} onClick={() => setOpen(id)} className={iconButton}><Pencil size={18} aria-hidden /></button>
                        <ConfirmButton label={`Delete ${description}`} className={iconButton} title={`Delete ${description}?`} text="It will no longer count towards what you've paid." confirm="Delete"
                          action={async () => { await deleteExpense(expense); await reload(); }}><Trash2 size={18} aria-hidden /></ConfirmButton>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {canEdit && unpaid.length > 0 && (
        <section aria-labelledby="unpaid" className={card}>
          <h2 id="unpaid" className="text-2xl font-bold">Planned, not paid yet</h2>
          <ul className="mt-3 divide-y divide-line">
            {unpaid.map((item) => (
              <li key={item.id} className="py-3">
                {open === item.id ? <ExpenseForm {...form} start={{ description: item.title, amount: item.estimated_cost!, currency: item.estimated_currency!, item_id: item.id, category_id: categoryFor(item, money.categories) }} /> : (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div className="min-w-0 flex-1 basis-40"><h3 className="break-words font-bold">{item.title}</h3><p className="text-muted">{[formatDay(item.day, "short"), item.booked !== null && (item.booked ? "Booked" : "To book")].filter(Boolean).join(", ")}</p></div>
                    <p className="font-bold tabular-nums">{formatMoney(item.estimated_cost!, item.estimated_currency!)}</p>
                    <button type="button" aria-label={`Mark ${item.title} as paid`} onClick={() => setOpen(item.id)} className="btn btn-quiet border border-line">Mark as paid</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
