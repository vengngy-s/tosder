"use client";
import { Download, X } from "lucide-react";
import { useRef, useState } from "react";
import type { ChatFile, Draft } from "@/lib/files";
import { useFile } from "./use-file";

/** A photo in the chat. Only its small preview is loaded until someone opens it. */
export function ChatPhoto({ file, draft, name }: { file: ChatFile; draft?: Draft; name: string }) {
  const { ref, url, error, retry } = useFile<HTMLDivElement>(file.id, true, draft?.small);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const shape = (file.width ?? 1) / (file.height ?? 1);
  const label = `Photo from ${name}`;
  return (
    <div ref={ref} className="max-w-full overflow-hidden rounded-2xl border border-line bg-mist" style={{ width: `clamp(7rem, ${20 * shape}rem, 16rem)`, aspectRatio: Math.min(Math.max(shape, 0.5), 2) }}>
      {error ? <Failed error={error} retry={retry} /> : url && (
        <button type="button" aria-label={`Open photo from ${name}`} disabled={Boolean(draft)} onClick={() => { setOpen(true); dialog.current?.showModal(); }} className="block size-full">
          {/* eslint-disable-next-line @next/next/no-img-element -- it only exists on this device */}
          <img src={url} alt={label} className="size-full object-cover" />
        </button>
      )}
      <dialog ref={dialog} aria-label={label} onClose={() => setOpen(false)} className="m-0 h-dvh max-h-none w-screen max-w-none bg-black text-white">
        {open && <Large file={file} label={label} preview={url} close={() => dialog.current?.close()} />}
      </dialog>
    </div>
  );
}

const Failed = ({ error, retry }: { error: string; retry: () => void }) => (
  <div className="grid size-full place-content-center gap-1 p-3 text-center text-sm"><p>{error}</p><button type="button" onClick={retry} className="min-h-10 font-semibold underline">Try again</button></div>
);

function Large({ file, label, preview, close }: { file: ChatFile; label: string; preview?: string; close: () => void }) {
  const { ref, url, error, retry } = useFile<HTMLDivElement>(file.id, false);
  const button = "grid size-12 place-items-center rounded-full bg-black/60 hover:bg-white/20";
  return (
    <div ref={ref} className="relative grid size-full place-items-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- it only exists on this device */}
      {error ? <Failed error={error} retry={retry} /> : <img src={url ?? preview} alt={label} className="absolute inset-0 size-full object-contain" />}
      {!url && !error && <p role="status" className="absolute bottom-6 rounded-full bg-black/60 px-4 py-2 font-semibold">Loading…</p>}
      <div className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] flex gap-2">
        {url && <a href={url} download={`Tosder ${file.id.slice(0, 8)}.jpg`} aria-label="Save photo" className={button}><Download size={22} aria-hidden /></a>}
        <button type="button" aria-label="Close" onClick={close} className={button}><X size={24} aria-hidden /></button>
      </div>
    </div>
  );
}
