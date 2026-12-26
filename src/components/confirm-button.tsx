"use client";
import { useRef, useState } from "react";
import { UserError } from "@/lib/errors";

type Props = { label: string; className: string; title: string; text: string; confirm: string; action: () => Promise<void>; children: React.ReactNode };

/** Asks before doing something that can't be undone here. */
export function ConfirmButton({ label, className, title, text, confirm, action, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  async function run() {
    setState({ busy: true });
    try {
      await action();
      dialog.current?.close();
      setState({});
    } catch (error) {
      setState({ error: error instanceof UserError ? error.message : "That didn't work. Check your connection and try again." });
    }
  }
  return (
    <>
      <button type="button" aria-label={label} className={className} onClick={() => { setState({}); dialog.current?.showModal(); }}>{children}</button>
      <dialog ref={dialog} aria-label={title} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-card p-6 text-left text-ink backdrop:bg-black/50">
        <h2 className="break-words text-2xl font-bold">{title}</h2>
        <p className="mt-2 text-muted">{text}</p>
        {state.error && <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-danger">{state.error}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" disabled={state.busy} onClick={() => void run()} className="btn bg-[#b3261e] text-white hover:bg-[#8c1d18] disabled:opacity-60">{state.busy ? "Please wait…" : confirm}</button>
          <button type="button" onClick={() => dialog.current?.close()} className="btn btn-quiet border border-line">Keep it</button>
        </div>
      </dialog>
    </>
  );
}
