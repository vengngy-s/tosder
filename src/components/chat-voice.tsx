"use client";
import { LoaderCircle, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { minutes } from "@/lib/files";
import { useFile } from "./use-file";

// One voice message plays at a time.
let playing: HTMLAudioElement | null = null;

export function ChatVoice({ id, seconds, local, name }: { id: string; seconds: number; local?: Blob; name: string }) {
  const { ref, url, error, retry } = useFile<HTMLDivElement>(id, false, local);
  const audio = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [broken, setBroken] = useState(false);
  // Leaving the chat stops the sound.
  useEffect(() => { const player = audio.current; return () => player?.pause(); }, [url]);
  async function toggle() {
    const player = audio.current!;
    if (!player.paused) return player.pause();
    if (playing !== player) playing?.pause();
    playing = player;
    try { await player.play(); } catch (reason) { if (!(reason instanceof DOMException && reason.name === "AbortError")) setBroken(true); }
  }
  if (error) return <div ref={ref} className="flex flex-wrap items-center gap-x-2">{error}<button type="button" onClick={retry} className="min-h-10 font-semibold underline">Try again</button></div>;
  return (
    <div ref={ref} className="flex w-56 max-w-full items-center gap-3">
      <button type="button" disabled={!url || broken} aria-label={`${on ? "Pause" : "Play"} voice message from ${name}, ${minutes(seconds)}`} onClick={() => void toggle()} className="grid size-11 shrink-0 place-items-center rounded-full border border-current disabled:opacity-60">
        {!url ? <LoaderCircle size={20} className="animate-spin" aria-hidden /> : on ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
      </button>
      <div className="min-w-0 flex-1">
        <div aria-hidden className="relative h-1.5 overflow-hidden rounded-full"><span className="absolute inset-0 bg-current opacity-25" /><span className="absolute inset-y-0 left-0 bg-current" style={{ width: `${Math.min(100, (at / Math.max(seconds, 0.1)) * 100)}%` }} /></div>
        <p className="mt-1.5 text-sm tabular-nums">{broken ? "This device can't play it." : minutes(on || at ? at : seconds)}</p>
      </div>
      {url && <audio ref={audio} src={url} preload="metadata" onPlay={() => setOn(true)} onPause={() => setOn(false)} onTimeUpdate={(event) => setAt(event.currentTarget.currentTime)} onEnded={() => { setOn(false); setAt(0); }} />}
    </div>
  );
}
