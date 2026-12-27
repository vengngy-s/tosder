"use client";
import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { type Chat, shortTime } from "@/lib/chat";
import { listTrips, type Trip } from "@/lib/trips";
import { useChats } from "./chats-provider";
import { Loading, LoadFailed } from "./load-states";
import { EmptyState, PageHeader } from "./page-parts";
import { RequireUser } from "./session-provider";
import { TripCover } from "./trip-cover";
import { useLoad } from "./use-load";

export function ChatList() {
  return <RequireUser>{(user) => <Chats userId={user.user_id} />}</RequireUser>;
}

function Chats({ userId }: { userId: string }) {
  const { chats, failed, reload } = useChats();
  // The trips are fetched again when a chat appears that isn't among them.
  const trips = useLoad(listTrips, `${userId} ${(chats ?? []).map(({ trip_id }) => trip_id).sort().join()}`);
  const header = <PageHeader title="Messages">One conversation for each group trip.</PageHeader>;
  if (failed || trips.status === "failed") return <>{header}<LoadFailed what="Your messages" retry={() => { void reload(); void trips.reload(); }} /></>;
  if (!chats || trips.status === "loading") return <>{header}<Loading /></>;
  const list = chats.flatMap((chat) => { const trip = trips.data.find(({ id }) => id === chat.trip_id); return trip ? [{ chat, trip }] : []; })
    .sort((a, b) => (b.chat.last_at ?? "").localeCompare(a.chat.last_at ?? "") || a.trip.title.localeCompare(b.trip.title));
  if (!list.length) {
    return (
      <>
        {header}
        <EmptyState icon={MessageCircle} title="No conversations yet" action={<Link href="/trips" className="btn btn-primary">Open my trips</Link>}>
          A trip gets its own chat as soon as someone joins it. Open a trip and choose People to invite them.
        </EmptyState>
      </>
    );
  }
  return <>{header}<ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">{list.map((item) => <Row key={item.trip.id} {...item} userId={userId} />)}</ul></>;
}

function Row({ chat, trip, userId }: { chat: Chat; trip: Trip; userId: string }) {
  const { unread, last_at, last_body, last_deleted, last_sender, last_name } = chat;
  return (
    <li className="relative flex items-center gap-4 p-4 hover:bg-mist sm:px-5">
      <TripCover trip={trip} sizes="4rem" className="size-14 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="min-w-0 text-lg font-bold"><Link href={`/messages/chat?id=${trip.id}`} className="block truncate after:absolute after:inset-0">{trip.title}</Link></h2>
          {last_at && <time dateTime={last_at} className="shrink-0 text-sm text-muted">{shortTime(last_at)}</time>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className={`truncate ${unread ? "font-semibold" : "text-muted"}`}>{last_at ? `${last_sender === userId ? "You" : last_name}: ${last_deleted ? "Message deleted" : last_body}` : "No messages yet. Say hello!"}</p>
          {unread > 0 && <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-forest px-1.5 text-sm font-bold tabular-nums text-white">{unread > 99 ? "99+" : unread}<span className="sr-only"> new</span></span>}
        </div>
      </div>
    </li>
  );
}
