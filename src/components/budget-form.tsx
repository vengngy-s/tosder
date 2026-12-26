"use client";
import { saveBudgets } from "@/lib/budget";
import { converter, formatMoney, type Money, readAmount, type Totals } from "@/lib/money";
import type { Trip } from "@/lib/trips";
import { CurrencyField } from "./currency-field";
import { Field, Form } from "./form";

type Props = { trip: Trip; money: Money; totals: Totals; close: () => void; saved: () => Promise<void> };

export function BudgetForm({ trip, money, totals, close, saved }: Props) {
  const convert = converter(trip.currency, money.rates);
  const current = (category: string | null) => {
    const budget = money.budgets.find(({ category_id }) => category_id === category);
    const amount = budget && convert(budget.amount, budget.currency);
    return amount === undefined || amount === null ? "" : String(Math.round(amount * 100) / 100);
  };
  return (
    <Form submit="Save budget" onCancel={close} action={async (values) => {
      const keys = ["total", ...money.categories.map(({ id }) => id)];
      await saveBudgets(trip.id, values.currency, Object.fromEntries(keys.map((key) => [key, readAmount(values[key] ?? "")])));
      await saved();
      close();
    }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Budget for the whole trip" name="total" inputMode="decimal" maxLength={16} autoFocus defaultValue={current(null)} />
        <CurrencyField label="Main currency" defaultValue={trip.currency} />
      </div>
      <fieldset>
        <legend className="text-lg font-bold">Planned by category</legend>
        <p className="mb-4 mt-1 max-w-[60ch] text-muted">All amounts here are in the main currency. Leave a category empty to add up the estimates in your daily plan.</p>
        <div className="grid gap-5 sm:grid-cols-2">
          {totals.categories.map(({ key, name, estimates }) => (
            <Field key={key} label={name} name={key} inputMode="decimal" maxLength={16} defaultValue={current(key)}
              hint={estimates ? `Daily plan: ${formatMoney(estimates, trip.currency)}` : undefined} />
          ))}
        </div>
      </fieldset>
    </Form>
  );
}
