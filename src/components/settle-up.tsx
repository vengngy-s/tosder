"use client";
import { ArrowRight, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteSettlement, saveSettlement } from "@/lib/budget";
import { formatDates, today } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { formatMoney, type Money, readAmount } from "@/lib/money";
import { whoOwesWhom } from "@/lib/split";
import type { Trip } from "@/lib/trips";
import { ConfirmButton } from "./confirm-button";
import { Field, Form } from "./form";

type Props = { trip: Trip; money: Money; userId: string; canEdit: boolean; reload: () => Promise<void> };

/** Who owes whom, what each person paid, and the money already given back. Only for trips with more than one person. */
export function SettleUp({ trip, money, userId, canEdit, reload }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  if (money.people.length < 2) return null;
  const { lines, payments } = whoOwesWhom(trip.currency, money);
  const show = (amount: number, currency = trip.currency) => formatMoney(amount, currency);
  const name = (id: string) => (id === userId ? "You" : money.people.find(({ user_id }) => user_id === id)?.name ?? "Unknown");
  const object = (id: string) => (id === userId ? "you" : name(id));
  return (
    <section aria-labelledby="owes" className="rounded-2xl border border-line bg-card p-5 sm:p-7">
      <h2 id="owes" className="text-2xl font-bold">Who owes whom</h2>
      {!payments.length && <p className="mt-2 text-muted">{money.expenses.length ? "Everyone is even. Nobody owes anything." : "Add what you paid, and Tosder works out who owes whom."}</p>}
      <ul className="mt-3 divide-y divide-line">
        {payments.map(({ from, to, amount }) => {
          const key = `${from} ${to}`;
          return (
            <li key={key} className="py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <p className="min-w-0 flex-1 basis-48 break-words text-lg"><strong>{name(from)}</strong> {from === userId ? "owe" : "owes"} <strong>{object(to)}</strong></p>
                <p className="text-lg font-bold tabular-nums">{show(amount)}</p>
                {canEdit && open !== key && <button type="button" aria-label={`Record payment from ${object(from)} to ${object(to)}`} onClick={() => setOpen(key)} className="btn btn-quiet border border-line">Record payment</button>}
              </div>
              {open === key && (
                <div className="mt-3 rounded-xl border border-field p-4">
                  <Form submit="Save payment" onCancel={() => setOpen(null)} action={async (values) => {
                    const value = readAmount(values.amount);
                    if (!value) throw new UserError("Enter how much was paid back.");
                    await saveSettlement(trip.id, { from, to, amount: value, currency: trip.currency, day: values.day, seen: money.settlements.length });
                    await reload();
                    setOpen(null);
                  }}>
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Field label={`Amount in ${trip.currency}`} name="amount" inputMode="decimal" required maxLength={16} autoFocus defaultValue={amount} />
                      <Field label="Date" name="day" type="date" required defaultValue={today()} />
                    </div>
                  </Form>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {money.expenses.length > 0 && (
        <>
          <h3 className="mt-6 text-lg font-bold">Each person</h3>
          <ul className="mt-1 divide-y divide-line">
            {lines.map(({ user_id, name: label, role, paid, share, balance }) => (
              <li key={user_id} className="grid grid-cols-2 gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_1.3fr]">
                <p className="col-span-2 break-words font-semibold sm:col-span-1">{label}{user_id === userId && " (you)"}{!role && <span className="block text-sm font-normal text-muted">Left the trip</span>}</p>
                <p className="tabular-nums"><span className="block text-sm text-muted">Paid</span>{show(paid)}</p>
                <p className="tabular-nums"><span className="block text-sm text-muted">Share of the costs</span>{show(share)}</p>
                <p className="col-span-2 tabular-nums sm:col-span-1 sm:text-right"><span className="hidden text-sm text-muted sm:block">Now</span><strong>{balance ? `${balance > 0 ? "Gets back" : "Owes"} ${show(Math.abs(balance))}` : "Even"}</strong></p>
              </li>
            ))}
          </ul>
        </>
      )}

      {money.settlements.length > 0 && (
        <>
          <h3 className="mt-6 text-lg font-bold">Paid back</h3>
          <ul className="mt-1 divide-y divide-line">
            {money.settlements.map(({ id, from_user, to_user, amount, currency, paid_on }) => (
              <li key={id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 break-words">{name(from_user)}<ArrowRight size={16} aria-label="paid" className="shrink-0 text-muted" />{object(to_user)}</p>
                  <p className="text-sm text-muted">{formatDates(paid_on, null)}</p>
                </div>
                <p className="font-bold tabular-nums">{show(amount, currency)}</p>
                {canEdit && (
                  <ConfirmButton label={`Delete payment from ${object(from_user)} to ${object(to_user)}`} className="-mr-2.5 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-mist" title="Delete this payment?"
                    text={`${show(amount, currency)} from ${object(from_user)} to ${object(to_user)} will count as not paid back.`} confirm="Delete" action={async () => { await deleteSettlement(id); await reload(); }}><Trash2 size={18} aria-hidden /></ConfirmButton>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
