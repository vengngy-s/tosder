"use client";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { countries, countryName } from "@/lib/countries";
import { UserError } from "@/lib/errors";
import { placePhoto } from "@/lib/photos";
import { addDestination, type Destination, type DestinationDetails, moveDestination, type Trip, updateDestination } from "@/lib/trips";
import { ConfirmButton } from "./confirm-button";
import { Field, Form, SelectField } from "./form";
import { PlacePhoto } from "./trip-cover";

const read = (values: Record<string, string>): DestinationDetails => {
  if (!values.name.trim()) throw new UserError("Enter the name of the place.");
  return { name: values.name.trim(), address: values.address.trim() || null, country_code: values.country || null, description: values.description.trim() || null };
};

function DestinationForm({ item, country, save, close }: { item?: Destination; country: string | null; save: (details: DestinationDetails) => Promise<void>; close: () => void }) {
  return (
    <div className="rounded-xl border border-field p-4 sm:p-5">
      <Form submit={item ? "Save destination" : "Add destination"} onCancel={close} action={async (values) => { await save(read(values)); close(); }}>
        <Field label="Place" name="name" required maxLength={160} autoFocus defaultValue={item?.name} />
        <Field label="Address or area" name="address" maxLength={300} hint="Optional" defaultValue={item?.address ?? ""} />
        <SelectField label="Country" name="country" defaultValue={item ? item.country_code ?? "" : country ?? ""}>
          <option value="">Not chosen yet</option>
          {countries.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
        </SelectField>
        <Field label="Notes" name="description" rows={2} maxLength={2000} hint="Optional" defaultValue={item?.description ?? ""} />
      </Form>
    </div>
  );
}

function Thumbnail({ place }: { place: Destination }) {
  const photo = placePhoto(place);
  return photo && <PlacePhoto photo={photo} sizes="6rem" className="mb-2 h-16 w-24 shrink-0 rounded-lg" />;
}

const iconButton = "grid size-11 place-items-center rounded-lg hover:bg-mist disabled:opacity-30 disabled:hover:bg-transparent";

export function Destinations({ trip, canEdit, reload }: { trip: Trip; canEdit: boolean; reload: () => Promise<void> }) {
  const [open, setOpen] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [moving, setMoving] = useState(false);
  const last = trip.destinations.length - 1;

  async function move(index: number, by: -1 | 1) {
    setMoving(true);
    setProblem("");
    try { await moveDestination(trip, index, by); await reload(); }
    catch { setProblem("The order didn't save. Check your connection and try again."); }
    setMoving(false);
  }

  return (
    <section aria-labelledby="destinations" className="rounded-2xl border border-line bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="destinations" className="text-2xl font-bold">Destinations</h2>
        {canEdit && open !== "new" && <button type="button" onClick={() => setOpen("new")} className="btn btn-quiet gap-2 border border-line"><Plus size={18} aria-hidden />Add destination</button>}
      </div>
      {problem && <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-danger">{problem}</p>}
      {last < 0 && open !== "new" && <p className="mt-3 text-muted">{canEdit ? "Add the places you'll visit, in the order you'll reach them." : "No destinations yet."}</p>}
      <ol className="mt-5">
        {trip.destinations.map((item, index) => (
          <li key={item.id} className="relative pb-5 pl-12 last:pb-0">
            {index < last && <span aria-hidden className="absolute bottom-0 left-[1.05rem] top-9 border-l-4 border-dotted border-cap" />}
            <span aria-hidden className="absolute left-0 top-0 grid h-9 w-9 place-items-center rounded-t-full border-2 border-night bg-cap font-display font-bold text-night">{index + 1}</span>
            {open === item.id
              ? <DestinationForm item={item} country={null} close={() => setOpen(null)} save={async (details) => { await updateDestination(item, details); await reload(); }} />
              : (
                <div className="flex flex-wrap items-start justify-between gap-x-4">
                  <div className="flex min-w-0 flex-1 basis-60 gap-4 pt-0.5">
                    <Thumbnail place={item} />
                    <div className="min-w-0">
                    <h3 className="break-words text-lg font-bold">{item.name}</h3>
                    <p className="break-words text-muted">{[item.address, countryName(item.country_code)].filter(Boolean).join(", ")}</p>
                    {item.description && <p className="mt-1 whitespace-pre-line break-words">{item.description}</p>}
                    </div>
                  </div>
                  {canEdit && (
                    <div className="-ml-2.5 flex">
                      <button type="button" aria-label={`Move ${item.name} earlier`} disabled={moving || index === 0} onClick={() => void move(index, -1)} className={iconButton}><ArrowUp size={19} aria-hidden /></button>
                      <button type="button" aria-label={`Move ${item.name} later`} disabled={moving || index === last} onClick={() => void move(index, 1)} className={iconButton}><ArrowDown size={19} aria-hidden /></button>
                      <button type="button" aria-label={`Edit ${item.name}`} onClick={() => setOpen(item.id)} className={iconButton}><Pencil size={18} aria-hidden /></button>
                      <ConfirmButton label={`Remove ${item.name}`} className={iconButton} title={`Remove ${item.name}?`} text="It will disappear from this trip for everyone." confirm="Remove"
                        action={async () => { await updateDestination(item, { deleted_at: new Date().toISOString() }); await reload(); }}><Trash2 size={18} aria-hidden /></ConfirmButton>
                    </div>
                  )}
                </div>
              )}
          </li>
        ))}
      </ol>
      {open === "new" && (
        <div className="mt-5"><DestinationForm country={trip.country_code} close={() => setOpen(null)} save={async (details) => { await addDestination(trip, details); await reload(); }} /></div>
      )}
    </section>
  );
}
