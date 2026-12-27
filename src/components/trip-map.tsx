"use client";
import { ArrowLeft, MapPin, Navigation } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { clock, sendMessage } from "@/lib/chat";
import { UserError } from "@/lib/errors";
import { distance, lengths, mapWait, type Place, sayAgo, sayDistance, tripLocations } from "@/lib/location";
import { getTrip } from "@/lib/trips";
import { Loading, LoadFailed } from "./load-states";
import { useLocationSharing } from "./location-provider";
import { EmptyState } from "./page-parts";
import { RequireUser } from "./session-provider";
import { TripNotFound } from "./trip-not-found";
import { useLoad } from "./use-load";
import { usePolling } from "./use-polling";

const PeopleMap = dynamic(() => import("./people-map"), { ssr: false, loading: () => <div className="h-[52dvh] min-h-72 rounded-2xl bg-mist lg:h-[68dvh]" /> });

export function TripMap() {
  const id = useSearchParams().get("id") ?? "";
  return <RequireUser>{(user) => <Page key={`${id} ${user.user_id}`} id={id} userId={user.user_id} />}</RequireUser>;
}

function Page({ id, userId }: { id: string; userId: string }) {
  const trip = useLoad(() => getTrip(id), `${id} ${userId}`);
  const { sharing } = useLocationSharing();
  const [state, setState] = useState<{ places: Place[] | null; failed: boolean; at: number }>({ places: null, failed: false, at: 0 });
  const look = useCallback(async () => {
    try { setState({ places: await tripLocations(id), failed: false, at: Date.now() }); }
    catch (error) { console.warn("Looking for locations failed.", error); setState((old) => ({ ...old, failed: true })); }
  }, [id]);
  usePolling(look, mapWait);

  if (trip.status === "loading") return <Loading />;
  if (trip.status === "failed") return <LoadFailed what="This map" retry={() => void trip.reload()} />;
  if (!trip.data) return <TripNotFound />;
  const { places, failed, at } = state;
  const me = places?.find(({ user_id }) => user_id === userId);
  const until = sharing[id];
  return (
    <>
      <header className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-4">
        <Link href={`/messages/chat?id=${id}`} aria-label="Back to the chat" className="-ml-2 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-mist"><ArrowLeft size={22} aria-hidden /></Link>
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-3xl font-bold tracking-tight">Where everyone is</h1>
          <p className="break-words text-muted">{trip.data.title}</p>
        </div>
        <ShareButton tripId={id} tripTitle={trip.data.title} userId={userId} until={until} done={look} />
      </header>
      {failed && <p role="status" className="mb-4 font-semibold text-danger">Tosder can&apos;t connect. These places may be old.</p>}
      {!places ? <Loading /> : !places.length ? (
        <EmptyState icon={MapPin} title="Nobody is sharing their location">Share yours to help your friends find you, at a market or a station for example. Only people in this trip can see it, for as long as you choose.</EmptyState>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <PeopleMap places={places} userId={userId} />
          <ul aria-label="People sharing their location" className="h-fit divide-y divide-line rounded-2xl border border-line bg-card px-5">
            {places.map((place) => {
              const mine = place.user_id === userId;
              return (
                <li key={place.user_id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-semibold">{mine ? "You" : place.name}</p>
                    <p className="text-sm text-muted">{[sayAgo(place.moved_at, at), !mine && me && `${sayDistance(distance(me, place))} from you`, place.accuracy > 100 && `accurate to ${sayDistance(place.accuracy)}`].filter(Boolean).join(", ")}</p>
                    <p className="text-sm text-muted">Shared until {clock(place.until)}</p>
                  </div>
                  {!mine && <a href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${place.name} in Google Maps`} className="btn btn-quiet gap-2 border border-line"><Navigation size={17} aria-hidden />Directions</a>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}

function ShareButton({ tripId, tripTitle, userId, until, done }: { tripId: string; tripTitle: string; userId: string; until?: string; done: () => Promise<void> }) {
  const { start, stop } = useLocationSharing();
  const dialog = useRef<HTMLDialogElement>(null);
  const [minutes, setMinutes] = useState(60);
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  async function run(action: () => Promise<void>) {
    setState({ busy: true });
    try { await action(); dialog.current?.close(); setState({}); }
    catch (error) { setState({ error: error instanceof UserError ? error.message : "That didn't work. Check your connection and try again." }); }
  }
  if (until) {
    return (
      <div>
        <button type="button" disabled={state.busy} onClick={() => void run(async () => { await stop(tripId); await done(); })} className="btn btn-quiet border border-line disabled:opacity-60">Stop sharing mine</button>
        {state.error && <p role="alert" className="mt-2 text-danger">{state.error}</p>}
      </div>
    );
  }
  const share = () => run(async () => {
    await start(tripId, minutes);
    const now = new Date().toISOString();
    const words = `I'm sharing my location for ${lengths.find(([length]) => length === minutes)![1]}.`;
    // So friends notice. Sharing already works if this fails.
    await sendMessage(tripId, { id: crypto.randomUUID(), sender_id: userId, body: words, created_at: now, changed_at: now, deleted_at: null, file: null }).catch((error) => console.warn("The message about sharing failed.", error));
    await done();
  });
  return (
    <>
      <button type="button" onClick={() => { setState({}); dialog.current?.showModal(); }} className="btn btn-primary gap-2"><MapPin size={18} aria-hidden />Share my location</button>
      <dialog ref={dialog} aria-label="Share my location" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-card p-6 text-left text-ink backdrop:bg-black/50">
        <h2 className="text-2xl font-bold">Share my location</h2>
        <p className="mt-2 break-words text-muted">Everyone in {tripTitle} can see where you are. It updates only while Tosder is open on your screen. After that, they see your last place and its time.</p>
        <fieldset className="mt-5">
          <legend className="font-semibold">For how long?</legend>
          <div className="mt-2 grid gap-2">
            {lengths.map(([length, label]) => (
              <label key={length} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-field px-4 has-checked:border-forest has-checked:bg-mist">
                <input type="radio" name="minutes" value={length} checked={minutes === length} onChange={() => setMinutes(length)} className="size-5 accent-forest dark:accent-link" />{label}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="mt-4 text-sm text-muted">You can stop at any time. Tosder keeps only your latest place, and writes a message in the chat so your friends know.</p>
        {state.error && <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-danger">{state.error}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" disabled={state.busy} onClick={() => void share()} className="btn btn-primary disabled:opacity-60">{state.busy ? "Finding you…" : "Start sharing"}</button>
          <button type="button" onClick={() => dialog.current?.close()} className="btn btn-quiet border border-line">Not now</button>
        </div>
      </dialog>
    </>
  );
}
