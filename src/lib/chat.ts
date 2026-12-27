import { today } from "./dates";
import { db } from "./db";
import { UserError } from "./errors";
import type { ChatFile, Draft } from "./files";

/** `state`, and `draft` for a file, are set only while this device is still sending the message. */
export type Message = { id: string; sender_id: string; body: string; created_at: string; changed_at: string; deleted_at: string | null; file: ChatFile | null; state?: "sending" | "failed"; draft?: Draft };
export type ChatPerson = { user_id: string; name: string; here: boolean };
export type Chat = { trip_id: string; unread: number; last_at: string | null; last_body: string | null; last_deleted: boolean | null; last_sender: string | null; last_name: string | null };

const pageSize = 50;
const columns = "id,sender_id,body,created_at,changed_at,deleted_at,file:chat_files(id,kind,width,height,seconds)";
const messages = (tripId: string) => db.from("messages").select(columns).eq("trip_id", tripId);
const rows = <T>({ data, error }: { data: unknown; error: unknown }) => { if (error) throw error; return data as T[]; };

export const myChats = async () => rows<Chat>(await db.rpc("my_chats"));
export const chatPeople = async (trip: string) => rows<ChatPerson>(await db.rpc("chat_people", { trip }));

/** The newest messages, or the ones before `before`. */
export async function loadMessages(tripId: string, before?: string) {
  const query = messages(tripId).order("created_at", { ascending: false }).limit(pageSize);
  const list = rows<Message>(await (before ? query.lt("created_at", before) : query));
  return { list, more: list.length === pageSize };
}

/** Everything sent or deleted since `list` was loaded. It looks back a little, because a slow message can be saved late. */
export async function loadChanges(tripId: string, list: Message[]) {
  const latest = list.reduce((max, { state, changed_at }) => (!state && changed_at > max ? changed_at : max), "");
  const query = messages(tripId).order("changed_at").limit(200);
  return rows<Message>(await (latest ? query.gt("changed_at", new Date(Date.parse(latest) - 10_000).toISOString()) : query));
}

/** Sending the same message again after a lost reply doesn't send it twice. */
export async function sendMessage(tripId: string, { id, sender_id, body, file }: Message) {
  const { error } = await db.from("messages").insert({ id, trip_id: tripId, sender_id, body, ...(file && { file_id: file.id }) });
  if (error?.code === "42501") throw new UserError("You are no longer in this trip.");
  if (error && error.code !== "23505") throw error;
}
export async function deleteMessage(id: string) {
  const { error } = await db.rpc("delete_message", { message: id });
  if (error) throw error;
}
export async function markRead(trip: string, upto: string) {
  const { error } = await db.rpc("mark_read", { trip, upto });
  if (error) throw error;
}

/** Adds or replaces messages, oldest first, with unsent ones last. Returns the same list when nothing changed. */
export function mergeMessages(list: Message[], incoming: Message[]) {
  const known = new Map(list.map((message) => [message.id, message]));
  const news = incoming.filter((message) => { const old = known.get(message.id); return !old || old.state !== message.state || old.changed_at !== message.changed_at; });
  if (!news.length) return list;
  for (const message of news) known.set(message.id, message);
  return [...known.values()].sort((a, b) => Number(Boolean(a.state)) - Number(Boolean(b.state)) || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
}

const dayOf = (moment: string) => today(new Date(moment));
/** Marks where a new day starts, and where one person's run of messages starts and ends. */
export function arrange(list: Message[]) {
  const together = (a?: Message, b?: Message) => Boolean(a && b && a.sender_id === b.sender_id && dayOf(a.created_at) === dayOf(b.created_at) && Date.parse(b.created_at) - Date.parse(a.created_at) < 5 * 60_000);
  return list.map((message, index) => ({
    message, newDay: !index || dayOf(list[index - 1].created_at) !== dayOf(message.created_at),
    first: !together(list[index - 1], message), last: !together(message, list[index + 1]),
  }));
}

/** Splits text into plain parts and web addresses. */
export function findLinks(text: string) {
  return text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,!?;:'()[\]{}])/).map((part, index) => ({ text: part, link: index % 2 === 1 })).filter((part) => part.text);
}

const local = (options: Intl.DateTimeFormatOptions) => (moment: string) => new Intl.DateTimeFormat("en-GB", options).format(new Date(moment));
export const clock = local({ hour: "2-digit", minute: "2-digit" });
export function dayLabel(moment: string, now = new Date()) {
  const day = dayOf(moment);
  if (day === today(now)) return "Today";
  if (day === today(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return "Yesterday";
  return local({ weekday: "short", day: "numeric", month: "short", ...(day.slice(0, 4) !== today(now).slice(0, 4) && { year: "numeric" }) })(moment);
}
export const shortTime = (moment: string, now = new Date()) => { const day = dayLabel(moment, now); return day === "Today" ? clock(moment) : day === "Yesterday" ? day : local({ day: "numeric", month: "short" })(moment); };

const minute = 60_000;
/** How long to wait before looking again. It slows down, then stops, when nobody touches the page. */
export const chatWait = (idle: number) => (idle < 2 * minute ? 3_000 : idle < 10 * minute ? 10_000 : idle < 60 * minute ? 30_000 : null);
export const listWait = (idle: number) => (idle < 10 * minute ? 8_000 : null);
export const badgeWait = (idle: number) => (idle < 10 * minute ? minute : null);
