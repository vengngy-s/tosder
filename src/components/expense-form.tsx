"use client";
import { useState } from "react";
import { type ExpenseFields, saveExpense } from "@/lib/budget";
import { formatDay } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { type Expense, type Money, readAmount } from "@/lib/money";
import type { Trip } from "@/lib/trips";
import { CurrencyField } from "./currency-field";
import { readSplit, SplitFields } from "./split-fields";
import { Field, Form, SelectField } from "./form";

type Props = { trip: Trip; money: Money; userId: string; expense?: Expense; start?: Partial<ExpenseFields>; close: () => void; saved: () => Promise<void> };

/** `start` fills in a new expense from a planned activity. */
export function ExpenseForm({ trip, money, userId, expense, start, close, saved }: Props) {
  const from: Partial<ExpenseFields> = expense ?? start ?? {};
  const [amount, setAmount] = useState(String(from.amount ?? ""));
  const [currency, setCurrency] = useState(from.currency ?? trip.currency);
  const shared = money.people.length > 1;
  return (
    <div className="rounded-xl border border-field bg-card p-4 sm:p-5">
      <Form submit={expense ? "Save expense" : "Add expense"} onCancel={close} action={async (values) => {
        const [description, amount] = [values.description.trim(), readAmount(values.amount)];
        if (!description) throw new UserError("Say what you paid for.");
        if (!amount) throw new UserError("Enter how much you paid.");
        await saveExpense(trip.id, expense ?? null, { description, amount, currency: values.currency, paid_on: values.paid_on || null, category_id: values.category || null, item_id: values.item || null, ...(shared && readSplit(values, amount, values.currency)) });
        await saved();
        close();
      }}>
        <Field label="What did you pay for?" name="description" required maxLength={200} autoFocus defaultValue={from.description} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Amount" name="amount" inputMode="decimal" required maxLength={16} defaultValue={from.amount ?? ""} onChange={(event) => setAmount(event.target.value)} />
          <CurrencyField defaultValue={from.currency ?? trip.currency} onChange={setCurrency} />
          <SelectField label="Category" name="category" defaultValue={from.category_id ?? ""}>
            <option value="">Not chosen</option>
            {money.categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </SelectField>
          <Field label="Date paid" name="paid_on" type="date" hint="Optional" defaultValue={from.paid_on ?? ""} />
        </div>
        {shared && <SplitFields people={money.people} userId={userId} expense={expense} amount={amount} currency={currency} />}
        {money.items.length > 0 && (
          <SelectField label="Activity in your plan" name="item" defaultValue={from.item_id ?? ""}>
            <option value="">Not linked</option>
            {money.items.map(({ id, day, title }) => <option key={id} value={id}>{formatDay(day, "short")}: {title}</option>)}
          </SelectField>
        )}
      </Form>
    </div>
  );
}
