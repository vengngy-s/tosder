"use client";
import { useState } from "react";
import { saveRate } from "@/lib/budget";
import { UserError } from "@/lib/errors";
import type { Rate, Totals } from "@/lib/money";
import type { Trip } from "@/lib/trips";
import { Field, Form, SelectField } from "./form";

type Props = { trip: Trip; rates: Rate[]; totals: Totals; canEdit: boolean; reload: () => Promise<void> };

/** One rate for each other currency used in the trip. */
export function Rates({ trip, rates, totals, canEdit, reload }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  if (!totals.foreign.length) return null;
  return (
    <section aria-labelledby="rates" className="rounded-2xl border border-line bg-card p-5 sm:p-7">
      <h2 id="rates" className="text-2xl font-bold">Exchange rates</h2>
      <ul className="mt-3 divide-y divide-line">
        {totals.foreign.map((code) => {
          const rate = rates.find(({ from_currency: a, to_currency: b }) => (a === code && b === trip.currency) || (a === trip.currency && b === code));
          return (
            <li key={code} className="py-3">
              {open === code ? <RateForm trip={trip} code={code} rate={rate} close={() => setOpen(null)} saved={reload} /> : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="tabular-nums">{rate ? <>1 {rate.from_currency} = <strong>{rate.rate}</strong> {rate.to_currency}</> : <><strong>{code}</strong> has no rate yet, so its amounts aren&apos;t counted.</>}</p>
                  {canEdit && <button type="button" aria-label={`${rate ? "Change" : "Add"} rate for ${code}`} onClick={() => setOpen(code)} className={`btn ${rate ? "btn-quiet border border-line" : "btn-primary"}`}>{rate ? "Change" : "Add rate"}</button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RateForm({ trip, code, rate, close, saved }: { trip: Trip; code: string; rate?: Rate; close: () => void; saved: () => Promise<void> }) {
  return (
    <Form submit="Save rate" onCancel={close} action={async ({ from, value }) => {
      const number = Number(value.trim().replace(",", "."));
      if (!(number > 0 && number < 1e9)) throw new UserError("Enter the rate as a number, like 0.84.");
      await saveRate(trip.id, from, from === code ? trip.currency : code, number);
      await saved();
      close();
    }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField label="Rate for" name="from" defaultValue={rate?.from_currency ?? code}>
          <option value={code}>1 {code} in {trip.currency}</option>
          <option value={trip.currency}>1 {trip.currency} in {code}</option>
        </SelectField>
        <Field label="Rate" name="value" inputMode="decimal" required maxLength={16} autoFocus defaultValue={rate?.rate} />
      </div>
    </Form>
  );
}
