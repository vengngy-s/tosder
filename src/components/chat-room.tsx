"use client";
import { ArrowDown, ArrowLeft, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { arrange, chatPeople, type ChatPerson, clock, dayLabel, findLinks, type Message } from "@/lib/chat";
import { getTrip } from "@/lib/trips";
import { useChats } from "./chats-provider";
import { ConfirmButton } from "./confirm-button";
import { Loading, LoadFailed } from "./load-states";
import { RequireUser } from "./session-provider";
import { TripNotFound } from "./trip-not-found";
import { useLoad } from "./use-load";
import { useMessages } from "./use-messages";

export function ChatRoom() {
  const id = useSearchParams().get("id") ?? "";
  return <RequireUser>{(user) => <Room key={`${id} ${user.user_id}`} id={id} userId={user.user_id} />}</RequireUser>;
}

async function load(id: string) {
  const trip = await getTrip(id);
  return trip && { trip, people: await chatPeople(id) };
}

function Room({ id, userId }: { id: string; userId: string }) {
  const result = useLoad(() => load(id), `${id} ${userId}`);
  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="This chat" retry={() => void result.reload()} />;
  if (!result.data) return <TripNotFound />;
  const { trip, people } = result.data;
  const here = people.filter((person) => person.here).length;
  return (
    <div className="-mb-28 -mt-8 flex min-h-[calc(100dvh-3.8rem)] flex-col lg:-my-12 lg:min-h-dvh">
      <header className="sticky top-0 z-10 -mx-4 flex items-center gap-2 border-b border-line bg-paper px-2 py-2 sm:-mx-8 sm:px-6 lg:-mx-12 lg:px-10">
        <Link href="/messages" aria-label="All messages" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-mist"><ArrowLeft size={22} aria-hidden /></Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold"><span className="block truncate">{trip.title}</span></h1>
          <Link href={`/trips/people?id=${trip.id}`} className="text-sm text-muted hover:underline">{here === 1 ? "Only you, for now" : `${here} people`}</Link>
        </div>
        <Link href={`/trips/view?id=${trip.id}`} className="btn btn-quiet shrink-0 border border-line">Open trip</Link>
      </header>
      <Conversation tripId={trip.id} userId={userId} people={people} refreshPeople={result.reload} />
    </div>
  );
}

const nearEnd = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 120;
const toEnd = () => window.scrollTo(0, document.documentElement.scrollHeight);

function Conversation({ tripId, userId, people, refreshPeople }: { tripId: string; userId: string; people: ChatPerson[]; refreshPeople: () => Promise<void> }) {
  const { reload } = useChats();
  const chat = useMessages(tripId, userId, reload);
  const { list, status, more, offline, error } = chat;
  const names = new Map(people.map(({ user_id, name }) => [user_id, name]));
  const newest = list.at(-1);

  // Stay at the newest message unless the person scrolled up. `left` is the newest one at that moment.
  const [left, setLeft] = useState<string | null>(null);
  const follow = useRef(true);
  const newestId = useRef<string>(undefined);
  const heightBefore = useRef<number | null>(null);
  useEffect(() => {
    const onScroll = () => { follow.current = nearEnd(); setLeft((old) => (follow.current ? null : old ?? newestId.current ?? null)); };
    // The page also gets longer when the writing box grows or a message fails.
    const size = new ResizeObserver(() => { if (follow.current) toEnd(); });
    size.observe(document.body);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { size.disconnect(); window.removeEventListener("scroll", onScroll); };
  }, []);
  useLayoutEffect(() => {
    newestId.current = list.at(-1)?.id;
    if (heightBefore.current !== null) { window.scrollBy(0, document.documentElement.scrollHeight - heightBefore.current); heightBefore.current = null; }
    else if (follow.current) toEnd();
  }, [list, status]);
  const unseen = left !== null && newest && newest.id !== left && newest.sender_id !== userId;

  // Someone new wrote, so their name isn't known yet.
  const stranger = list.find(({ sender_id }) => !names.has(sender_id))?.sender_id;
  const askNames = useRef(refreshPeople);
  useEffect(() => { askNames.current = refreshPeople; }, [refreshPeople]);
  useEffect(() => { if (stranger) void askNames.current(); }, [stranger]);

  const [fetching, setFetching] = useState<"busy" | "failed" | null>(null);
  async function earlier() {
    setFetching("busy");
    follow.current = false;
    heightBefore.current = document.documentElement.scrollHeight;
    const done = await chat.older().then(() => true, () => { heightBefore.current = null; return false; });
    setFetching(done ? null : "failed");
  }

  if (status === "loading") return <div className="py-6"><Loading /></div>;
  if (status === "failed") return <div className="py-6"><LoadFailed what="The messages" retry={() => void chat.refresh()} /></div>;
  return (
    <>
      <div className="flex flex-1 flex-col justify-end py-5 [overflow-anchor:none]">
        {more && (
          <div className="mb-4 text-center">
            <button type="button" disabled={fetching === "busy"} onClick={() => void earlier()} className="btn btn-quiet border border-line disabled:opacity-60">{fetching === "busy" ? "Please wait…" : "Show earlier messages"}</button>
            {fetching === "failed" && <p role="alert" className="mt-2 text-danger">They didn&apos;t load. Check your connection and try again.</p>}
          </div>
        )}
        {!list.length && <div className="m-auto max-w-sm py-10 text-center"><h2 className="text-xl font-bold">No messages yet</h2><p className="mt-1.5 text-muted">Everyone in this trip can read and write here. People who join later can read it too.</p></div>}
        <div role="log" aria-label="Messages"><ol>
          {arrange(list).map(({ message, newDay, first, last }) => (
            <li key={message.id}>
              {newDay && <p className="my-4 text-center text-sm font-semibold text-muted">{dayLabel(message.created_at)}</p>}
              <Bubble message={message} mine={message.sender_id === userId} name={names.get(message.sender_id) ?? "Unknown"} first={first} last={last}
                remove={() => chat.remove(message.id)} retry={() => void chat.retry(message)} discard={() => chat.discard(message.id)} />
            </li>
          ))}
        </ol></div>
      </div>
      <div className="sticky bottom-0 -mx-4 border-t border-line bg-paper px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12">
        {unseen && <button type="button" onClick={toEnd} className="btn btn-primary absolute -top-14 left-1/2 -translate-x-1/2 gap-2 shadow-lg"><ArrowDown size={18} aria-hidden />New messages</button>}
        {(offline || error) && <p role="status" className="mb-2 text-sm font-semibold text-danger">{error ?? "Tosder can't connect. New messages appear when you're back online."}</p>}
        <Composer send={(body) => { follow.current = true; void chat.send(body); }} />
      </div>
    </>
  );
}

type BubbleProps = { message: Message; mine: boolean; name: string; first: boolean; last: boolean; remove: () => Promise<void>; retry: () => void; discard: () => void };

function Bubble({ message, mine, name, first, last, remove, retry, discard }: BubbleProps) {
  const { body, created_at, deleted_at, state } = message;
  return (
    <div className={`group flex flex-col ${mine ? "items-end" : "items-start"} ${first ? "mt-3" : "mt-1"}`}>
      {first && !mine && <p className="mb-1 max-w-full truncate px-1 text-sm font-semibold">{name}</p>}
      <div className={`flex max-w-[88%] items-center gap-1 sm:max-w-[75%] lg:max-w-[65%] ${mine ? "flex-row-reverse" : ""}`}>
        {deleted_at ? <p className="rounded-2xl border border-dashed border-field px-3.5 py-2 italic text-muted">Message deleted</p> : (
          <p className={`min-w-0 whitespace-pre-wrap rounded-2xl px-3.5 py-2 [overflow-wrap:anywhere] ${mine ? "bg-forest text-white" : "border border-line bg-card"} ${state ? "opacity-70" : ""}`}>
            {findLinks(body).map(({ text, link }, index) => (link ? <a key={index} href={text} target="_blank" rel="noopener noreferrer" className="underline">{text}</a> : text))}
          </p>
        )}
        {mine && !deleted_at && !state && (
          <ConfirmButton label="Delete message" className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-mist focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0" title="Delete this message?"
            text="Its text will be gone for everyone in the trip. You can't undo this." confirm="Delete" action={remove}><Trash2 size={16} aria-hidden /></ConfirmButton>
        )}
      </div>
      {state === "sending" && <p className="mt-0.5 px-1 text-xs text-muted">Sending…</p>}
      {state === "failed" && (
        <p role="alert" className="mt-0.5 flex items-center gap-1 px-1 text-sm text-danger">Not sent.
          <button type="button" onClick={retry} className="min-h-10 px-1.5 font-semibold underline">Try again</button>
          <button type="button" onClick={discard} className="min-h-10 px-1.5 font-semibold underline">Remove</button>
        </p>
      )}
      {last && !state && <time dateTime={created_at} className="mt-0.5 px-1 text-xs text-muted">{clock(created_at)}</time>}
    </div>
  );
}

function Composer({ send }: { send: (body: string) => void }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const field = box.current!;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight + 2, 160)}px`;
  }, [text]);
  function submit() {
    if (!text.trim()) return;
    send(text.trim());
    setText("");
    box.current?.focus();
  }
  return (
    <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <textarea ref={box} rows={1} value={text} maxLength={4000} aria-label="Message" placeholder="Write a message" onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // With a keyboard, Enter sends. On a phone it starts a new line, and never while a word is still being composed.
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { event.preventDefault(); submit(); }
        }}
        className="block min-h-12 flex-1 resize-none rounded-2xl border border-field bg-card px-4 py-[0.7rem] text-base text-ink" />
      <button type="submit" aria-label="Send" disabled={!text.trim()} className="grid size-12 shrink-0 place-items-center rounded-full bg-forest text-white disabled:opacity-45"><Send size={20} aria-hidden /></button>
    </form>
  );
}
