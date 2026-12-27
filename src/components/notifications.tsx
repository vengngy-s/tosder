"use client";
import { Bell, MessageCircle, Settings } from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { dayLabel, listWait } from "@/lib/chat";
import { type Choices, listNotifications, loadChoices, type Notification, readNotifications, withNewest } from "@/lib/notifications";
import { listTrips } from "@/lib/trips";
import { useChats } from "./chats-provider";
import { Invitations, loadInvitations } from "./invitations";
import { Loading, LoadFailed } from "./load-states";
import { NotificationRow } from "./notification-row";
import { EmptyState, PageHeader } from "./page-parts";
import { RequireUser } from "./session-provider";
import { useLoad } from "./use-load";
import { usePolling } from "./use-polling";

export function Notifications() {
  return <RequireUser>{(user) => <Page key={user.user_id} userId={user.user_id} email={user.email} />}</RequireUser>;
}

const loadRest = async (userId: string) => { const [invitations, choices] = await Promise.all([loadInvitations(), loadChoices(userId).catch((): Choices | null => null)]); return { invitations, choices }; };

function Page({ userId, email }: { userId: string; email: string }) {
  const { chats, reload } = useChats();
  const rest = useLoad(() => loadRest(userId), userId);
  const [state, setState] = useState<{ status: "loading" | "failed" | "ready"; list: Notification[]; more: boolean }>({ status: "loading", list: [], more: false });
  const [older, setOlder] = useState<"busy" | "failed" | null>(null);
  // Reading them here clears the bell, but they stay marked as new until the person leaves this page.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const paged = useRef(false);

  const look = useCallback(async () => {
    try {
      const newest = await listNotifications();
      setState((old) => ({ status: "ready", list: withNewest(old.list, newest), more: paged.current ? old.more : newest.more }));
      const unread = newest.list.filter((note) => note.unread);
      if (unread.length && document.visibilityState === "visible") {
        setFresh((old) => new Set([...old, ...unread.map(({ id }) => id)]));
        await readNotifications(newest.list[0].created_at);
        await reload();
      }
    } catch (error) {
      console.warn("Notifications didn't load.", error);
      setState((old) => (old.status === "ready" ? old : { ...old, status: "failed" }));
    }
  }, [reload]);
  usePolling(look, listWait);

  async function showEarlier() {
    setOlder("busy");
    try {
      const { list, more } = await listNotifications(state.list.at(-1)?.created_at);
      paged.current = true;
      setState((old) => { const ids = new Set(old.list.map(({ id }) => id)); return { ...old, list: [...old.list, ...list.filter(({ id }) => !ids.has(id))], more }; });
      setOlder(null);
    } catch { setOlder("failed"); }
  }

  const header = <PageHeader title="Notifications" action={<Link href="/settings#notifications" className="btn btn-quiet gap-2 border border-line"><Settings size={18} aria-hidden />Choose what you get</Link>}>What others changed in your trips.</PageHeader>;
  if (state.status === "failed") return <>{header}<LoadFailed what="Your notifications" retry={() => void look()} /></>;
  if (state.status === "loading" || rest.status === "loading") return <>{header}<Loading /></>;
  const { invitations, choices } = rest.status === "ready" ? rest.data : { invitations: { waiting: 0, invitations: [] }, choices: null };
  const talking = choices?.notify_messages === false ? [] : (chats ?? []).filter(({ unread }) => unread > 0);
  const invited = invitations.waiting + invitations.invitations.length > 0;
  const days = new Map<string, Notification[]>();
  for (const note of state.list) { const day = dayLabel(note.created_at); days.set(day, [...(days.get(day) ?? []), note]); }
  return (
    <>
      {header}
      {invited && <Invitations list={invitations} email={email} reload={async () => { await rest.reload(); await reload(); }} />}
      {talking.length > 0 && <NewMessages userId={userId} chats={talking} />}
      {!state.list.length && !invited && !talking.length && <EmptyState icon={Bell} title="No notifications yet">When someone joins a trip of yours, changes its plan or adds an expense you share, you will see it here.</EmptyState>}
      <div className="space-y-6">
        {[...days].map(([day, notes]) => (
          <section key={day}>
            <h2 className="mb-2 text-lg font-bold">{day}</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">{notes.map((note) => <NotificationRow key={note.id} note={note} isNew={note.unread || fresh.has(note.id)} />)}</ul>
          </section>
        ))}
      </div>
      {state.more && (
        <div className="mt-6 text-center">
          <button type="button" disabled={older === "busy"} onClick={() => void showEarlier()} className="btn btn-quiet border border-line disabled:opacity-60">{older === "busy" ? "Please wait…" : "Show earlier"}</button>
          {older === "failed" && <p role="alert" className="mt-2 text-danger">They didn&apos;t load. Check your connection and try again.</p>}
        </div>
      )}
    </>
  );
}

function NewMessages({ userId, chats }: { userId: string; chats: { trip_id: string; unread: number }[] }) {
  const trips = useLoad(listTrips, `${userId} ${chats.map(({ trip_id }) => trip_id).sort().join()}`);
  const title = (id: string) => (trips.status === "ready" ? trips.data.find((trip) => trip.id === id)?.title : undefined) ?? "your trip";
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-lg font-bold">New messages</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
        {chats.map(({ trip_id, unread }) => (
          <li key={trip_id} className="relative flex items-center gap-4 px-4 py-4 hover:bg-mist sm:px-5">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-forest text-white"><MessageCircle size={19} /></span>
            <Link href={`/messages/chat?id=${trip_id}`} className="min-w-0 [overflow-wrap:anywhere] after:absolute after:inset-0">{unread > 99 ? "Over 99" : unread} new {unread === 1 ? "message" : "messages"} in <strong>{title(trip_id)}</strong></Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
