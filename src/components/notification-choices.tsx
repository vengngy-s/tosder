"use client";
import { useState } from "react";
import { type Choices, loadChoices, saveChoices } from "@/lib/notifications";
import { useLoad } from "./use-load";

const options: { key: keyof Choices; label: string; hint: string }[] = [
  { key: "notify_trip_changes", label: "Trips", hint: "People who join or leave, and changes to the plan, name and dates" },
  { key: "notify_expenses", label: "Expenses", hint: "Costs you share, and money paid back" },
  { key: "notify_messages", label: "New messages", hint: "Also listed under Notifications. The number on Messages always shows." },
];

/** What a person hears about. Each choice is saved at once. */
export function NotificationChoices({ userId }: { userId: string }) {
  const saved = useLoad(() => loadChoices(userId), userId);
  const [changed, setChanged] = useState<Partial<Choices>>({});
  const [status, setStatus] = useState<{ text: string; failed?: boolean } | null>(null);
  async function change(key: keyof Choices, value: boolean) {
    setChanged((old) => ({ ...old, [key]: value }));
    setStatus({ text: "Saving…" });
    try { await saveChoices(userId, { [key]: value }); setStatus({ text: "Saved" }); }
    catch { setChanged((old) => ({ ...old, [key]: !value })); setStatus({ text: "That didn't save. Check your connection and try again.", failed: true }); }
  }
  return (
    <section id="notifications" aria-labelledby="notify" className="scroll-mt-6 rounded-2xl border border-line bg-card p-6 sm:p-8">
      <h2 id="notify" className="text-xl font-bold">Notifications</h2>
      <p className="mt-1 text-muted">Choose what appears under Notifications. Changes to your own access, such as being removed from a trip, always do.</p>
      {saved.status === "loading" && <p role="status" className="mt-4 text-muted">Loading…</p>}
      {saved.status === "failed" && <p role="alert" className="mt-4 text-danger">Your choices didn&apos;t load. <button type="button" onClick={() => void saved.reload()} className="min-h-11 font-semibold underline">Try again</button></p>}
      {saved.status === "ready" && (
        <ul className="mt-3 divide-y divide-line">
          {options.map(({ key, label, hint }) => (
            <li key={key}>
              <label className="flex cursor-pointer items-center gap-4 py-3">
                <span className="min-w-0 flex-1"><span className="font-semibold">{label}</span><span className="block text-sm text-muted">{hint}</span></span>
                <input type="checkbox" checked={changed[key] ?? saved.data[key]} onChange={(event) => void change(key, event.target.checked)} className="size-6 shrink-0 accent-forest dark:accent-link" />
              </label>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className={`min-h-6 text-sm font-semibold ${status?.failed ? "text-danger" : "text-muted"}`}>{status?.text}</p>
    </section>
  );
}
