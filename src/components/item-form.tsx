"use client";
import { useState } from "react";
import { formatDay } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { categories, type Category, type Details, type Item, type Mode, modes, type PlanDay, readWebsite, saveItem } from "@/lib/itinerary";
import { readAmount } from "@/lib/money";
import type { Trip } from "@/lib/trips";
import { CurrencyField } from "./currency-field";
import { Field, Form, SelectField } from "./form";

type Props = { trip: Trip; days: PlanDay[]; day: string; item?: Item; close: () => void; saved: () => Promise<void> };

export function ItemForm({ trip, days, day, item, close, saved }: Props) {
  const [category, setCategory] = useState<Category>(item?.category ?? "attraction");
  const details = item?.details ?? {};
  const travel = category === "transportation";
  const hasMore = Boolean(item && (item.description || item.destination_id || details.booking_reference || details.website_url || details.phone));

  async function save(values: Record<string, string>) {
    const text = (name: string) => values[name]?.trim() || null;
    const title = text("title");
    if (!title) throw new UserError("Give the activity a name.");
    if (values.end && !values.start) throw new UserError("Add a start time, or clear the end time.");
    const extra: Details = travel
      ? { mode: values.mode as Mode, from_place: text("from"), to_place: text("to"), service_number: text("service"), booking_reference: text("booking") }
      : { booking_reference: text("booking"), phone: text("phone"), website_url: readWebsite(values.website ?? "") };
    const cost = readAmount(values.cost ?? "");
    await saveItem(trip.id, item ?? null, values.day, {
      title, category, start_time: text("start"), end_time: text("end"), location: travel ? null : text("location"),
      notes: text("notes"), description: text("description"), destination_id: text("destination"),
      estimated_cost: cost, estimated_currency: cost === null ? null : values.currency, booked: values.booked ? values.booked === "yes" : null,
    }, extra);
    await saved();
    close();
  }

  return (
    <div className="rounded-xl border border-field bg-card p-4 sm:p-5">
      <Form submit={item ? "Save activity" : "Add activity"} onCancel={close} action={save}>
        <Field label="Activity" name="title" required maxLength={160} autoFocus defaultValue={item?.title} />
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField label="Category" name="category" defaultValue={category} onChange={(value) => setCategory(value as Category)}>
            {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SelectField>
          <SelectField label="Day" name="day" defaultValue={item?.day ?? day}>
            {days.map(({ date, number }) => <option key={date} value={date}>{number ? `Day ${number}, ` : ""}{formatDay(date, "short")}</option>)}
          </SelectField>
          <Field label="Start time" name="start" type="time" defaultValue={item?.start_time ?? ""} />
          <Field label="End time" name="end" type="time" defaultValue={item?.end_time ?? ""} />
        </div>
        {travel ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="From" name="from" maxLength={200} defaultValue={details.from_place ?? ""} />
            <Field label="To" name="to" maxLength={200} defaultValue={details.to_place ?? ""} />
            <SelectField label="Travel by" name="mode" defaultValue={details.mode ?? "car"}>
              {Object.entries(modes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </SelectField>
            <Field label="Flight, train or bus number" name="service" maxLength={60} defaultValue={details.service_number ?? ""} />
          </div>
        ) : <Field label="Location" name="location" maxLength={300} defaultValue={item?.location ?? ""} />}
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Estimated cost" name="cost" inputMode="decimal" maxLength={16} defaultValue={item?.estimated_cost ?? ""} />
          <CurrencyField defaultValue={item?.estimated_currency ?? trip.currency} />
          <SelectField label="Booking" name="booked" defaultValue={item?.booked === true ? "yes" : item?.booked === false ? "no" : ""}>
            <option value="">Not needed</option><option value="no">To book</option><option value="yes">Booked</option>
          </SelectField>
        </div>
        <Field label="Notes" name="notes" rows={2} maxLength={4000} defaultValue={item?.notes ?? ""} />
        <details open={hasMore} className="rounded-lg border border-line px-4 py-3">
          <summary className="cursor-pointer font-semibold">More details</summary>
          <div className="mt-4 space-y-5">
            {trip.destinations.length > 0 && (
              <SelectField label="Destination" name="destination" defaultValue={item?.destination_id ?? ""}>
                <option value="">Not linked</option>
                {trip.destinations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </SelectField>
            )}
            <Field label="Description" name="description" rows={3} maxLength={4000} defaultValue={item?.description ?? ""} />
            <Field label="Booking reference" name="booking" maxLength={100} defaultValue={details.booking_reference ?? ""} />
            {!travel && <Field label="Website" name="website" maxLength={500} inputMode="url" defaultValue={details.website_url ?? ""} />}
            {!travel && <Field label="Phone" name="phone" type="tel" maxLength={40} defaultValue={details.phone ?? ""} />}
          </div>
        </details>
      </Form>
    </div>
  );
}
