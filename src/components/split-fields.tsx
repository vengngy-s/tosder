"use client";
import { useState } from "react";
import type { ExpenseFields } from "@/lib/budget";
import { UserError } from "@/lib/errors";
import { type Expense, formatMoney, readAmount } from "@/lib/money";
import { equalShares, type Person } from "@/lib/split";
import { SelectField } from "./form";

/** An amount as typed so far, or null while it isn't one. */
const typed = (text: string) => { try { return readAmount(text); } catch { return null; } };
const cents = (amount: number) => Math.round(amount * 100);
const personName = ({ user_id, name, role }: Person, userId: string) => `${name}${user_id === userId ? " (you)" : role ? "" : " (left the trip)"}`;

/** Reads the fields below from their form. */
export function readSplit(values: Record<string, string>, total: number, currency: string): Pick<ExpenseFields, "paid_by" | "split"> {
  const named = (prefix: string) => Object.entries(values).filter(([key]) => key.startsWith(prefix)).map(([key, value]) => [key.slice(prefix.length), value] as const);
  if (values.method !== "custom") {
    const people = named("with-").map(([id]) => id);
    if (!people.length) throw new UserError("Choose at least one person to split this between.");
    return { paid_by: values.paid_by, split: { method: "equal", people } };
  }
  const amounts = Object.fromEntries(named("share-").map(([id, value]) => [id, readAmount(value) ?? 0]));
  const left = cents(total) - Object.values(amounts).reduce((sum, amount) => sum + cents(amount), 0);
  if (left) throw new UserError(`The shares must add up to ${formatMoney(total, currency)}. ${formatMoney(Math.abs(left) / 100, currency)} is ${left > 0 ? "left to share" : "too much"}.`);
  return { paid_by: values.paid_by, split: { method: "custom", amounts } };
}

type Props = { people: Person[]; userId: string; expense?: Expense; amount: string; currency: string };

/** Who paid, and how the cost is shared. A new expense is split equally between everyone in the trip. */
export function SplitFields({ people: everyone, userId, expense, amount, currency }: Props) {
  // People who left can keep their part in an old expense, but can't be added to a new one.
  const people = everyone.filter(({ user_id, role }) => role || expense?.parts.some((part) => part.user_id === user_id));
  const [method, setMethod] = useState<"equal" | "custom">(expense?.split_method === "custom" ? "custom" : "equal");
  const [chosen, setChosen] = useState(() => people.filter(({ user_id }) => !expense || expense.parts.some((part) => part.user_id === user_id && part.owed_amount > 0)).map(({ user_id }) => user_id));
  const [shares, setShares] = useState<Record<string, string>>(() => Object.fromEntries((expense?.parts ?? []).filter((part) => part.owed_amount).map((part) => [part.user_id, String(part.owed_amount)])));
  const total = typed(amount) ?? 0;
  const left = cents(total) - people.reduce((sum, { user_id }) => sum + cents(typed(shares[user_id] ?? "") ?? 0), 0);

  function choose(next: "equal" | "custom") {
    // Typing exact amounts starts from the equal ones.
    if (next === "custom" && method === "equal" && total && chosen.length) setShares(Object.fromEntries(Object.entries(equalShares(total, chosen)).map(([id, share]) => [id, share.toFixed(2)])));
    setMethod(next);
  }
  const everyoneChosen = chosen.length === people.length;
  return (
    <div className="space-y-5 rounded-xl bg-mist p-4">
      <SelectField label="Who paid?" name="paid_by" defaultValue={expense?.parts.find((part) => part.paid_amount > 0)?.user_id ?? userId}>
        {people.map((person) => <option key={person.user_id} value={person.user_id}>{personName(person, userId)}</option>)}
      </SelectField>
      <fieldset>
        <legend className="font-semibold">Who is it for?</legend>
        <input type="hidden" name="method" value={method} />
        <div role="group" aria-label="How to split" className="mt-1.5 flex w-fit rounded-xl border border-field bg-card p-1">
          {([["equal", "Equally"], ["custom", "Exact amounts"]] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={method === value} onClick={() => choose(value)} className={`min-h-10 rounded-lg px-4 font-semibold ${method === value ? "bg-forest text-white" : "hover:bg-mist"}`}>{label}</button>
          ))}
        </div>
        <ul className="mt-3 divide-y divide-line">
          {people.map((person) => {
            const { user_id: id } = person;
            const name = personName(person, userId);
            return (
              <li key={id}>
                {method === "equal" ? (
                  <label className="flex min-h-12 cursor-pointer items-center gap-3">
                    <input type="checkbox" name={`with-${id}`} checked={chosen.includes(id)} onChange={(event) => setChosen(event.target.checked ? [...chosen, id] : chosen.filter((other) => other !== id))} className="size-5 shrink-0 accent-forest dark:accent-link" />
                    <span className="min-w-0 break-words">{name}</span>
                  </label>
                ) : (
                  <label className="flex min-h-14 items-center justify-between gap-3">
                    <span className="min-w-0 break-words">{name}</span>
                    <input name={`share-${id}`} inputMode="decimal" maxLength={16} placeholder="0" value={shares[id] ?? ""} onChange={(event) => setShares({ ...shares, [id]: event.target.value })}
                      aria-label={`Share of ${name}`} className="h-11 w-28 shrink-0 rounded-lg border border-field bg-card px-3 text-right text-base tabular-nums text-ink" />
                  </label>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-2 flex min-h-11 flex-wrap items-center justify-between gap-x-4">
          <p role="status" className="tabular-nums">
            {method === "equal" ? (chosen.length > 0 && total > 0 ? <><strong>{formatMoney(total / chosen.length, currency)}</strong> each</> : chosen.length ? "" : "Choose at least one person.")
              : left === 0 ? (total > 0 ? "All shared" : "") : <><strong>{formatMoney(Math.abs(left) / 100, currency)}</strong> {left > 0 ? "left to share" : "too much"}</>}
          </p>
          {method === "equal" && people.length > 2 && <button type="button" onClick={() => setChosen(everyoneChosen ? [] : people.map(({ user_id }) => user_id))} className="min-h-11 font-semibold text-link underline">{everyoneChosen ? "Choose no one" : "Choose everyone"}</button>}
        </div>
      </fieldset>
    </div>
  );
}
