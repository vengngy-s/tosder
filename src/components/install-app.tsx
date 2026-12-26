"use client";
import { Download, X } from "lucide-react";
import { useRef, useSyncExternalStore } from "react";
import { asset } from "@/lib/asset";
import { install, onDeviceChange, readInstall } from "@/lib/device";

const steps = [
  ["iPhone or iPad", "In Safari, tap Share, then Add to Home Screen."],
  ["Android", "In Chrome, tap the ⋮ menu, then Install app or Add to Home screen."],
  ["Computer", "In Chrome or Edge, click the install icon in the address bar."],
];

/** Opens the install steps. Hidden once Tosder is running as an installed app. */
export function InstallApp({ className }: { className: string }) {
  const state = useSyncExternalStore(onDeviceChange, readInstall, () => "manual");
  const dialog = useRef<HTMLDialogElement>(null);
  if (state === "installed") return null;
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={className}>
        <Download size={20} strokeWidth={1.9} aria-hidden />Install app
      </button>
      <dialog ref={dialog} aria-labelledby="install-title" onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-card p-0 text-ink backdrop:bg-black/50">
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id="install-title" className="text-2xl font-bold">Install Tosder</h2>
            <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-mist"><X aria-hidden /></button>
          </div>
          <p className="mt-1 text-muted">Open it from your home screen, like any other app.</p>
          {state === "offered" && (
            <button type="button" className="btn btn-primary mt-5 w-full" onClick={() => { dialog.current?.close(); void install(); }}>Install on this device</button>
          )}
          <div className="mt-6 hidden items-center gap-5 lg:flex">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={asset("/qr.svg")} alt="QR code for the Tosder website" className="size-32 shrink-0 rounded-lg" />
            <p><strong>To put it on your phone,</strong> scan this code with the phone&apos;s camera, then follow the steps below.</p>
          </div>
          <dl className="mt-6 space-y-3">
            {steps.map(([device, text]) => (
              <div key={device}><dt className="font-semibold">{device}</dt><dd className="text-muted">{text}</dd></div>
            ))}
          </dl>
        </div>
      </dialog>
    </>
  );
}
