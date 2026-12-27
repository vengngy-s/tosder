"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { countries } from "@/lib/countries";
import { UserError } from "@/lib/errors";
import { createTrip, getTrip, type Shown, updateTrip, type Trip, type TripDetails, visibilities, type Visibility } from "@/lib/trips";
import { Field, Form, SelectField } from "./form";
import { Loading, LoadFailed } from "./load-states";
import { PageHeader } from "./page-parts";
import { RequireUser } from "./session-provider";
import { TripNotFound } from "./trip-not-found";
import { useLoad } from "./use-load";

function readDetails(values: Record<string, string>): TripDetails {
  const [start, end] = [values.start || null, values.end || null];
  if (!values.title.trim()) throw new UserError("Give your trip a name.");
  if (end && !start) throw new UserError("Add the day you leave, or clear the return date.");
  if (start && end && end < start) throw new UserError("The return date is before the day you leave. Check both dates.");
  return { title: values.title.trim(), description: values.description.trim() || null, country_code: values.country || null, start_date: start, end_date: end };
}

function TripFields({ trip, canPublish }: { trip?: Trip; canPublish: boolean }) {
  return (
    <>
      <Field label="Trip name" name="title" required maxLength={120} defaultValue={trip?.title} />
      <Field label="Description" name="description" rows={3} maxLength={4000} hint="Optional" defaultValue={trip?.description ?? ""} />
      <SelectField label="Main country" name="country" defaultValue={trip?.country_code ?? ""}>
        <option value="">Not chosen yet</option>
        {countries.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
      </SelectField>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Leave" name="start" type="date" defaultValue={trip?.start_date ?? ""} />
        <Field label="Return" name="end" type="date" defaultValue={trip?.end_date ?? ""} />
      </div>
      {canPublish && <VisibilityFields trip={trip} />}
    </>
  );
}

function VisibilityFields({ trip }: { trip?: Trip }) {
  const [visibility, setVisibility] = useState<Visibility>(trip?.visibility ?? "private");
  const [showPlan, setShowPlan] = useState(trip?.show_plan ?? false);
  return (
    <>
      <fieldset>
        <legend className="font-semibold">Who can see this trip?</legend>
        <div className="mt-1.5 divide-y divide-line rounded-lg border border-field">
          {visibilities.map(({ value, label, text }) => (
            <label key={value} className="flex cursor-pointer gap-3 p-3 has-checked:bg-mist">
              <input type="radio" name="visibility" value={value} checked={visibility === value} onChange={() => setVisibility(value)} className="mt-1 size-5 shrink-0 accent-forest" />
              <span><span className="font-semibold">{label}</span><span className="block text-muted">{text}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {visibility === "public" && (
        <div className="rounded-lg border border-field p-3">
          <label className="flex cursor-pointer gap-3">
            <input type="checkbox" name="show_plan" checked={showPlan} onChange={(event) => setShowPlan(event.target.checked)} className="mt-1 size-5 shrink-0 accent-forest" />
            <span><span className="font-semibold">Also show the places and daily plan</span><span className="block text-muted">Others see what you do each day, with times and descriptions, and can copy it. Notes, costs, booking details and the address of where you stay are left out.</span></span>
          </label>
          {showPlan && <p className="mt-3 border-l-4 border-cap pl-3">Before or during a trip, this tells everyone where you are and when. You can wait and switch it on when you are home.</p>}
        </div>
      )}
    </>
  );
}

/** What the fields above say. A trip that isn't public never keeps the plan switched on. */
const readShown = (values: Record<string, string>): Shown => ({ visibility: values.visibility as Visibility, show_plan: values.visibility === "public" && values.show_plan === "on" });

const card = "max-w-2xl rounded-2xl border border-line bg-card p-6 sm:p-8";

export function NewTrip() {
  const router = useRouter();
  return (
    <RequireUser>
      {(user) => (
        <>
          <PageHeader title="New trip">Only the name is needed. Everything else can wait.</PageHeader>
          <div className={card}>
            <Form submit="Create trip" onCancel={() => router.push("/trips")} action={async (values) => {
              const id = await createTrip(user.user_id, { ...readDetails(values), ...readShown(values) });
              router.push(`/trips/view?id=${id}`);
            }}><TripFields canPublish /></Form>
          </div>
        </>
      )}
    </RequireUser>
  );
}

export function EditTrip() {
  const id = useSearchParams().get("id") ?? "";
  return <RequireUser>{(user) => <Editor id={id} userId={user.user_id} />}</RequireUser>;
}

function Editor({ id, userId }: { id: string; userId: string }) {
  const router = useRouter();
  const trip = useLoad(() => getTrip(id), id);
  if (trip.status === "loading") return <Loading />;
  if (trip.status === "failed") return <LoadFailed what="This trip" retry={() => void trip.reload()} />;
  if (!trip.data) return <TripNotFound />;
  const current = trip.data;
  const canPublish = current.owner_id === userId;
  const back = () => router.push(`/trips/view?id=${id}`);
  return (
    <>
      <PageHeader title="Edit trip">{current.title}</PageHeader>
      <div className={card}>
        <Form submit="Save changes" onCancel={back} action={async (values) => {
          await updateTrip(current, { ...readDetails(values), ...(canPublish && readShown(values)) });
          back();
        }}><TripFields trip={current} canPublish={canPublish} /></Form>
      </div>
    </>
  );
}
