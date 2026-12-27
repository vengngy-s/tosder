"use client";
import { ArrowLeft, CalendarDays, Compass, Copy, Flag, MapPin, Pencil, Share2, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { countryName } from "@/lib/countries";
import { addDays, daysBetween, formatDates, formatDay, today } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { byDay, copyTrip, openPublicTrip, type PublicItem, type PublicTrip as Trip, reasons, reportTrip } from "@/lib/explore";
import { categories, modes, timeRange } from "@/lib/itinerary";
import { keepPublicTrip } from "@/lib/people";
import { CategoryIcon } from "./category-icon";
import { Field, Form, SelectField } from "./form";
import { Loading, LoadFailed } from "./load-states";
import { EmptyState } from "./page-parts";
import { useSession } from "./session-provider";
import { TripCover } from "./trip-cover";
import { useLoad } from "./use-load";

const quiet = "btn btn-quiet gap-2 border border-line";

/** A trip as strangers see it. Its owner sees the same page, so there are no surprises. */
export function PublicTrip() {
  const id = useSearchParams().get("id") ?? "";
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.user_id : null;
  const result = useLoad(() => openPublicTrip(id), id);
  useEffect(() => { if (userId) keepPublicTrip(null); }, [userId]);
  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="This trip" retry={() => void result.reload()} />;
  const trip = result.data;
  if (!trip) return <EmptyState icon={Compass} title="This trip isn't public" action={<Link href="/explore" className="btn btn-primary">Explore other trips</Link>}>The traveller may have made it private or deleted it.</EmptyState>;
  const mine = trip.traveller_id === userId;
  const days = trip.start_date && trip.end_date ? daysBetween(trip.start_date, trip.end_date) + 1 : null;
  const facts = [
    { icon: CalendarDays, label: "Dates", value: `${formatDates(trip.start_date, trip.end_date)}${days ? `, ${days} ${days === 1 ? "day" : "days"}` : ""}` },
    { icon: MapPin, label: "Main country", value: countryName(trip.country_code) ?? "Not chosen yet" },
    { icon: UserRound, label: "Traveller", value: <Link href={`/explore/traveller?id=${trip.traveller_id}`} className="break-words underline">{trip.traveller}</Link> },
  ];
  return (
    <div className="space-y-6">
      <Link href="/explore" className="inline-flex min-h-11 items-center gap-2 font-semibold text-link"><ArrowLeft size={19} aria-hidden />Explore</Link>
      {mine && <p className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-mist px-5 py-3"><span>This is what everyone sees of your trip.{!trip.show_plan && " The places and daily plan are hidden."}</span><Link href={`/trips/edit?id=${trip.id}`} className={quiet}><Pencil size={17} aria-hidden />Change what is shown</Link></p>}
      <section className="overflow-hidden rounded-2xl border border-line bg-card">
        <TripCover trip={trip} sizes="100vw" credit className="h-52 w-full sm:h-80" />
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <h1 className="min-w-0 flex-1 basis-64 break-words text-3xl font-bold tracking-tight sm:text-4xl">{trip.title}</h1>
            <div className="flex flex-wrap gap-2">
              <ShareButton title={trip.title} />
              {!mine && session.status !== "loading" && <CopyButton trip={trip} signedIn={Boolean(userId)} />}
            </div>
          </div>
          {trip.description && <p className="mt-5 max-w-[70ch] whitespace-pre-line break-words text-lg">{trip.description}</p>}
          <dl className="mt-6 grid gap-5 border-t border-line pt-6 sm:grid-cols-3">
            {facts.map(({ icon: Icon, label, value }) => <div key={label} className="flex gap-3"><Icon size={21} className="mt-0.5 shrink-0 text-link" aria-hidden /><div className="min-w-0"><dt className="text-sm text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div></div>)}
          </dl>
        </div>
      </section>
      {trip.destinations.length > 0 && (
        <section aria-labelledby="places" className="rounded-2xl border border-line bg-card p-5 sm:p-7">
          <h2 id="places" className="text-2xl font-bold">Places</h2>
          <ol className="mt-4 space-y-3">
            {trip.destinations.map(({ name, country_code, description }, index) => (
              <li key={index} className="flex gap-4"><span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-mist font-bold">{index + 1}</span>
                <div className="min-w-0"><h3 className="break-words font-bold">{name}</h3>{countryName(country_code) && <p className="text-muted">{countryName(country_code)}</p>}{description && <p className="mt-1 max-w-[65ch] whitespace-pre-line break-words">{description}</p>}</div></li>
            ))}
          </ol>
        </section>
      )}
      {trip.items.length > 0 && <Plan items={trip.items} start={trip.start_date} />}
      {!trip.show_plan && !mine && <p className="text-muted">{trip.traveller} shares only the outline of this trip.</p>}
      {userId && !mine && <ReportButton trip={trip} />}
    </div>
  );
}

function placeOf({ category, mode, from_place, to_place, location, place }: PublicItem) {
  if (category === "transportation") return [mode && mode !== "other" ? modes[mode] : categories.transportation, [from_place, to_place].filter(Boolean).join(" → ")].filter(Boolean).join(", ");
  return [categories[category], location, place].filter(Boolean).join(", ");
}

function Plan({ items, start }: { items: PublicItem[]; start: string | null }) {
  return (
    <section aria-labelledby="plan" className="space-y-5">
      <h2 id="plan" className="text-2xl font-bold">Daily plan</h2>
      {byDay(items).map(([day, list]) => (
        <section key={day} aria-labelledby={`day-${day}`} className="rounded-2xl border border-line bg-card p-5 sm:p-7">
          <h3 id={`day-${day}`} className="flex items-center gap-4">
            <span className="grid h-14 w-12 shrink-0 place-items-center rounded-t-full border-2 border-night bg-cap pt-2 font-display text-xl font-bold text-night"><span className="sr-only">Day </span>{day > 0 ? day : "–"}</span>
            <span className="text-xl font-bold sm:text-2xl">{start ? formatDay(addDays(start, day - 1)) : `Day ${day}`}</span>
          </h3>
          <ol className="mt-6 space-y-6">
            {list.map((item) => {
              const time = timeRange({ start_time: item.start_time?.slice(0, 5) ?? null, end_time: item.end_time?.slice(0, 5) ?? null });
              return (
                <li key={item.id} className="flex gap-4">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-mist"><CategoryIcon item={{ category: item.category, details: { mode: item.mode ?? undefined } }} size={22} /></span>
                  <div className="min-w-0">
                    {time && <p className="font-semibold tabular-nums text-link">{time}</p>}
                    <h4 className="break-words text-lg font-bold leading-snug">{item.title}</h4>
                    <p className="break-words text-muted">{placeOf(item)}</p>
                    {item.description && <p className="mt-2 max-w-[65ch] whitespace-pre-line break-words">{item.description}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </section>
  );
}

function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href;
    if ("share" in navigator && window.matchMedia("(pointer: coarse)").matches) { await navigator.share({ title: `${title} | Tosder`, url }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { window.prompt("Copy this link", url); }
  }
  return <button type="button" onClick={() => void share()} className={quiet}><Share2 size={18} aria-hidden /><span aria-live="polite">{copied ? "Link copied" : "Share"}</span></button>;
}

const dialogStyle = "m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-card p-6 text-left text-ink backdrop:bg-black/50";

function CopyButton({ trip, signedIn }: { trip: Trip; signedIn: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  // The same id again after a lost reply, so a second try can't make a second trip.
  const [id] = useState(() => crypto.randomUUID());
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="btn btn-primary gap-2"><Copy size={18} aria-hidden />Copy to my trips</button>
      <dialog ref={dialog} aria-label="Copy to my trips" className={dialogStyle}>
        <h2 className="text-2xl font-bold">Copy to my trips</h2>
        {signedIn ? (
          <>
            <p className="mb-5 mt-2 text-muted">You get a private trip of your own{trip.show_plan ? " with the same places and daily plan" : ""}. Change anything you like; the original stays as it is.</p>
            <Form submit="Copy trip" onCancel={() => dialog.current?.close()} action={async (values) => {
              if (!values.starts) throw new UserError("Choose the day you leave.");
              await copyTrip(trip.id, id, values.starts);
              router.push(`/trips/view?id=${id}`);
            }}><Field label="When do you leave?" name="starts" type="date" required min={addDays(today(), -365)} max="2099-12-31" hint="You can change it later." /></Form>
          </>
        ) : (
          <>
            <p className="mb-5 mt-2 text-muted">Create a free account to keep this trip and make it your own. You will come back to this page.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Link href="/sign-up" onClick={() => keepPublicTrip(trip.id)} className="btn btn-primary">Create an account</Link>
              <Link href="/sign-in" onClick={() => keepPublicTrip(trip.id)} className={quiet}>Sign in</Link>
            </div>
            <button type="button" onClick={() => dialog.current?.close()} className="mt-3 min-h-11 font-semibold underline">Not now</button>
          </>
        )}
      </dialog>
    </>
  );
}

function ReportButton({ trip }: { trip: Trip }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="inline-flex min-h-11 items-center gap-2 text-muted underline"><Flag size={16} aria-hidden />Report this trip</button>
      <dialog ref={dialog} aria-label="Report this trip" className={dialogStyle}>
        <h2 className="text-2xl font-bold">Report this trip</h2>
        <p className="mb-5 mt-2 text-muted">Tell the people who run Tosder what is wrong with it. {trip.traveller} won&apos;t know who reported it.</p>
        <Form submit="Send report" onCancel={() => dialog.current?.close()} action={async ({ reason, note }) => { await reportTrip(trip.id, reason, note); return "Thank you. Your report was sent."; }}>
          <SelectField label="What is wrong?" name="reason">{reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
          <Field label="More details" name="note" rows={3} maxLength={1000} hint="Optional" />
        </Form>
      </dialog>
    </>
  );
}
