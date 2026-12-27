"use client";
import { Camera, ImagePlus, Mic, Send, Square, Trash2, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { UserError } from "@/lib/errors";
import { type Draft, longestVoice, minutes, mostPhotos, readPhoto } from "@/lib/files";
import { ChatVoice } from "./chat-voice";
import { useFile } from "./use-file";
import { canRecord, useRecorder } from "./use-recorder";

const icon = "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-mist focus-within:outline-2 focus-within:outline-offset-2";
const round = "grid size-12 shrink-0 place-items-center rounded-full bg-forest text-white disabled:opacity-45";

/** Where people write, add photos and record their voice. */
export function ChatComposer({ send }: { send: (body: string, drafts: Draft[]) => void }) {
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<{ id: string; draft: Draft }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const voice = useRecorder();
  const box = useRef<HTMLTextAreaElement>(null);
  const writing = !voice.draft && voice.status !== "recording";
  useLayoutEffect(() => {
    const field = box.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight + 2, 160)}px`;
  }, [text, writing]);

  async function addPhotos(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (!files.length) return;
    setBusy(true);
    const room = mostPhotos - photos.length;
    setError(files.length > room ? `You can send ${mostPhotos} photos at a time.` : null);
    // One after another: a phone may not have the memory for ten at once.
    for (const file of files.slice(0, room)) {
      try { const draft = await readPhoto(file); setPhotos((old) => [...old, { id: crypto.randomUUID(), draft }]); }
      catch (reason) { setError(reason instanceof UserError ? reason.message : "A photo could not be added."); }
    }
    setBusy(false);
  }
  function submit() {
    if (busy || (!text.trim() && !photos.length)) return;
    send(text.trim(), photos.map(({ draft }) => draft));
    setText("");
    setPhotos([]);
    setError(null);
    box.current?.focus();
  }

  if (voice.draft) {
    const draft = voice.draft;
    return (
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Delete recording" onClick={voice.reset} className={icon}><Trash2 size={20} aria-hidden /></button>
        <div className="flex min-w-0 flex-1 justify-center"><ChatVoice id="new" seconds={draft.seconds ?? 0} local={draft.full} name="you" /></div>
        <button type="button" aria-label="Send voice message" onClick={() => { send("", [draft]); voice.reset(); }} className={round}><Send size={20} aria-hidden /></button>
      </div>
    );
  }
  if (voice.status === "recording") {
    return (
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Cancel recording" onClick={voice.reset} className={icon}><X size={22} aria-hidden /></button>
        <p className="flex flex-1 items-center justify-center gap-2.5 text-lg font-semibold tabular-nums"><span aria-hidden className="size-3 animate-pulse rounded-full bg-[#c8372d]" /><span className="sr-only">Recording </span>{minutes(voice.seconds)}<span className="text-sm font-normal text-muted">of {minutes(longestVoice)}</span></p>
        <button type="button" aria-label="Stop recording" onClick={voice.stop} className={round}><Square size={18} fill="currentColor" aria-hidden /></button>
      </div>
    );
  }
  const problem = error ?? voice.error;
  return (
    <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
      {problem && <p role="alert" className="mb-2 text-sm font-semibold text-danger">{problem}</p>}
      {(photos.length > 0 || busy) && (
        <ul aria-label="Photos to send" className="mb-2 flex gap-2 overflow-x-auto pb-1 pt-1.5">
          {photos.map(({ id, draft }, index) => <li key={id} className="relative shrink-0"><Thumb id={id} draft={draft} /><button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => setPhotos(photos.filter((photo) => photo.id !== id))} className="absolute right-0 top-0 grid size-10 place-items-start justify-items-end p-1"><span className="grid size-6 place-items-center rounded-full bg-black/70 text-white"><X size={14} aria-hidden /></span></button></li>)}
          {busy && <li role="status" className="grid h-20 w-24 shrink-0 place-items-center rounded-xl bg-mist text-sm text-muted">Preparing…</li>}
        </ul>
      )}
      <div className="flex items-end gap-1.5">
        <label className={`${icon} mb-0.5`}><ImagePlus size={22} aria-hidden /><span className="sr-only">Add photos</span><input type="file" accept="image/*" multiple disabled={busy} className="sr-only" onChange={(event) => void addPhotos(event.target)} /></label>
        {!text && <label className={`${icon} mb-0.5 [@media(hover:hover)]:hidden`}><Camera size={22} aria-hidden /><span className="sr-only">Take a photo</span><input type="file" accept="image/*" capture="environment" disabled={busy} className="sr-only" onChange={(event) => void addPhotos(event.target)} /></label>}
        <textarea ref={box} rows={1} value={text} maxLength={4000} aria-label="Message" placeholder="Write a message" onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // With a keyboard, Enter sends. On a phone it starts a new line, and never while a word is still being composed.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { event.preventDefault(); submit(); }
          }}
          className="mr-0.5 block min-h-12 min-w-0 flex-1 resize-none rounded-2xl border border-field bg-card px-4 py-[0.7rem] text-base text-ink" />
        {!text.trim() && !photos.length && canRecord() ? <button key="mic" type="button" aria-label="Record a voice message" disabled={voice.status === "asking" || busy} onClick={() => { setError(null); void voice.start(); }} className={round}><Mic size={21} aria-hidden /></button>
          : <button key="send" type="submit" aria-label="Send" disabled={busy || (!text.trim() && !photos.length)} className={round}><Send size={20} aria-hidden /></button>}
      </div>
    </form>
  );
}

function Thumb({ id, draft }: { id: string; draft: Draft }) {
  const { ref, url } = useFile<HTMLDivElement>(id, true, draft.small);
  // eslint-disable-next-line @next/next/no-img-element -- it only exists on this device
  return <div ref={ref} className="size-20 overflow-hidden rounded-xl bg-mist">{url && <img src={url} alt="" className="size-full object-cover" />}</div>;
}
