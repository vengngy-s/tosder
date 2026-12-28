"use client";
import { ImageUp, Images, Search, X } from "lucide-react";
import { useRef, useState } from "react";
import { type CoverPhoto, problemWith, saveCover, searchPhotos, searchWords } from "@/lib/covers";
import { readPhoto } from "@/lib/files";
import { chosenPhoto, photosOf } from "@/lib/photos";
import type { Trip } from "@/lib/trips";
import { PlacePhoto } from "./trip-cover";
import { useLoad } from "./use-load";

/** Lets people who can edit a trip change its cover: a free photo of any place, or a picture of their own. */
export function CoverChooser({ trip, reload }: { trip: Trip; reload: () => Promise<unknown> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); dialog.current?.showModal(); }} className="absolute right-3 top-3 flex min-h-11 items-center gap-2 rounded-full bg-black/65 px-4 font-semibold text-white hover:bg-black/80"><Images size={18} aria-hidden />Change cover</button>
      <dialog ref={dialog} aria-label="Choose a cover" onClose={() => setOpen(false)} className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-2xl border border-line bg-card p-5 text-left text-ink backdrop:bg-black/50 sm:p-7">
        {open && <Choices trip={trip} close={() => dialog.current?.close()} reload={reload} />}
      </dialog>
    </>
  );
}

function Choices({ trip, close, reload }: { trip: Trip; close: () => void; reload: () => Promise<unknown> }) {
  const [words, setWords] = useState(() => searchWords(trip.title));
  const [text, setText] = useState(words);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(cover: () => Promise<Parameters<typeof saveCover>[1]> | Parameters<typeof saveCover>[1]) {
    setSaving(true);
    setError(null);
    try {
      await saveCover(trip, await cover());
      await reload();
      close();
    } catch (reason) { setError(problemWith(reason)); setSaving(false); }
  }
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-2xl font-bold">Choose a cover</h2>
        <button type="button" aria-label="Close" onClick={close} className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-full hover:bg-mist"><X size={22} aria-hidden /></button>
      </div>
      <form role="search" className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); if (text.trim()) setWords(text.trim()); }}>
        <input type="search" aria-label="Search photos" placeholder="A place, such as Koh Rong" maxLength={100} value={text} onChange={(event) => setText(event.target.value)} className="h-12 min-w-0 flex-1 rounded-lg border border-field bg-card px-3 text-base text-ink" />
        <button type="submit" className="btn btn-primary gap-2"><Search size={18} aria-hidden />Search</button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="btn btn-quiet cursor-pointer gap-2 border border-line focus-within:outline-2 focus-within:outline-offset-2"><ImageUp size={18} aria-hidden />Upload my own photo
          <input type="file" accept="image/*" disabled={saving} className="sr-only" onChange={({ target }) => { const file = target.files?.[0]; target.value = ""; if (file) void save(async () => ({ picture: await readPhoto(file) })); }} /></label>
        {(trip.cover_photo || trip.cover_file) && <button type="button" disabled={saving} onClick={() => void save(() => null)} className="min-h-11 font-semibold underline">Let Tosder choose</button>}
      </div>
      {trip.visibility === "public" && <p className="mt-3 border-l-4 border-cap pl-3">This trip is public, so everyone will see its cover.</p>}
      {error && <p role="alert" className="mt-3 font-semibold text-danger">{error}</p>}
      {saving && <p role="status" className="mt-3 font-semibold">Saving the cover…</p>}
      <Results key={words} words={words} disabled={saving} choose={(photo) => void save(() => ({ photo }))} />
      <p className="mt-5 text-sm text-muted">These photos come from Wikimedia Commons and are free to use. Tosder shows who took them.</p>
    </>
  );
}

function Results({ words, disabled, choose }: { words: string; disabled: boolean; choose: (photo: CoverPhoto) => void }) {
  const found = useLoad(() => searchPhotos(words), "photos");
  const known: CoverPhoto[] = photosOf(words).map(({ file, place, by, licence, width }) => ({ file, place, by, licence, width }));
  const list = [...known, ...(found.status === "ready" ? found.data.filter(({ file }) => !known.some((photo) => photo.file === file)) : [])];
  return (
    <div className="mt-5">
      {list.length > 0 && (
        <ul aria-label="Photos" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {list.map((photo) => (
            <li key={photo.file}>
              <button type="button" disabled={disabled} onClick={() => choose(photo)} aria-label={`Use ${photo.place}, by ${photo.by}`} className="block w-full overflow-hidden rounded-xl border border-line text-left hover:border-link disabled:opacity-60">
                <span className="block aspect-[3/2] bg-mist"><PlacePhoto photo={chosenPhoto(photo)} sizes="(min-width: 640px) 15rem, 45vw" className="size-full" /></span>
                <span className="block truncate px-2.5 pt-2 text-sm font-semibold">{photo.place}</span>
                <span className="block truncate px-2.5 pb-2 text-sm text-muted">{photo.by}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {found.status === "loading" && <p role="status" className="py-6 text-center text-muted">Looking for photos…</p>}
      {found.status === "failed" && <p role="alert" className="py-4">The photo search didn&apos;t answer. <button type="button" onClick={() => void found.reload()} className="min-h-11 font-semibold underline">Try again</button></p>}
      {found.status === "ready" && !list.length && <p className="py-6 text-center">No free photos found for &ldquo;{words}&rdquo;. Try only the name of the place, or upload your own.</p>}
    </div>
  );
}
